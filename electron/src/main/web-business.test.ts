// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createServer, type Server } from 'node:http';
import { createHash } from 'node:crypto';
import type { Duplex } from 'node:stream';
import { mkdtemp, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebBusinessProvider } from './web-business';
import { admittedBusinessPath } from './web-business-routes';

let server: Server, provider: WebBusinessProvider, root: string;
let received: Buffer, requests: number;
let upgraded: Set<Duplex>, closedSockets: number;
beforeEach(async () => {
  upgraded = new Set();
  closedSockets = 0;
  received = Buffer.alloc(0);
  requests = 0;
  server = createServer(async (req, res) => {
    requests++;
    if (req.headers['x-voicestudio-worker'] !== 'test-worker-secret') {
      res.writeHead(403);
      res.end();
      return;
    }
    if (req.url === '/history?wait=1') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.flushHeaders();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    received = Buffer.concat(chunks);
    res.writeHead(200, { 'content-type': 'audio/wav', 'x-audio-path': 'real-output.wav' });
    res.end(received.length ? received : Buffer.alloc(150000, 7));
  });
  server.on('upgrade', (request, socket) => {
    if (!request.url?.includes('worker_token=test-worker-secret')) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    upgraded.add(socket);
    socket.on('close', () => {
      closedSockets++;
      upgraded.delete(socket);
    });
    const accept = createHash('sha1')
      .update(String(request.headers['sec-websocket-key']) + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    const event = Buffer.from('{"kind":"ping"}');
    socket.write(Buffer.concat([Buffer.from([0x81, event.length]), event]));
    socket.on('data', (data) => {
      if ((data[0] & 0x0f) === 8) socket.end(Buffer.from([0x88, 0]));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  root = await mkdtemp(join(tmpdir(), 'voicestudio-web-test-'));
  provider = new WebBusinessProvider(
    {
      integration: { registerProvider: vi.fn(), pollProvider: () => new Promise(() => {}) },
      aiConfig: { get: () => ({ revision: 8 }) },
    } as never,
    {
      baseUrl: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
      status: { stage: 'ready' },
      requestHeaders: () => ({ 'X-VoiceStudio-Worker': 'test-worker-secret' }),
      websocketUrl: (path: string) =>
        `ws://127.0.0.1:${(server.address() as { port: number }).port}${path}?worker_token=test-worker-secret`,
    } as never,
    root,
    undefined,
    500,
  );
});
afterEach(async () => {
  await provider.close();
  for (const socket of upgraded) socket.destroy();
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rmdir(root);
});
it('expires abandoned real sockets without closing another active page from the same caller', async () => {
  await provider.dispatch('caller-a', 'socket.open', { id: 'idle-page', channel: 'events' });
  await provider.dispatch('caller-a', 'socket.open', { id: 'active-page', channel: 'events' });
  expect(closedSockets).toBe(0);
  await new Promise((resolve) => setTimeout(resolve, 350));
  const active = (await provider.dispatch('caller-a', 'socket.read', {
    id: 'active-page',
    sequence: 0,
  })) as { messages: string[]; closed: boolean };
  expect(active.closed).toBe(false);
  expect(active.messages).toContain('{"kind":"ping"}');
  for (let attempt = 0; attempt < 45 && closedSockets === 0; attempt++)
    await new Promise((resolve) => setTimeout(resolve, 10));
  expect(closedSockets).toBe(1);
  await expect(
    provider.dispatch('caller-a', 'socket.read', { id: 'idle-page', sequence: 0 }),
  ).rejects.toThrow('Unknown');
  expect(
    (
      (await provider.dispatch('caller-a', 'socket.read', { id: 'active-page', sequence: 1 })) as {
        closed: boolean;
      }
    ).closed,
  ).toBe(false);
  await provider.dispatch('caller-a', 'socket.close', { id: 'active-page' });
});
async function completed(id: string) {
  for (let count = 0; count < 200; count++) {
    const value = await provider.dispatch('caller-a', 'request.read', { id, offset: 0 });
    if ((value as { state: string }).state === 'completed') return value as any;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error('Request did not complete');
}

it('rejects traversal, encoded separators, arbitrary URLs, native saves and Runtime operations', () => {
  for (const path of [
    'https://example.com/history',
    '//example.com/history',
    '/audio/../secret',
    '/audio/%2e%2e%2fsecret',
    '/profiles/a%2fconsent',
    '/runtime/ai',
    '/system/set-env',
    '/export',
  ])
    expect(() => admittedBusinessPath('POST', path)).toThrow();
  expect(admittedBusinessPath('GET', '/audio/books%2Fchapter.wav')).toBe(
    '/audio/books%2Fchapter.wav',
  );
});
it('binds uploads and responses to the verified consumer and rejects unordered or incomplete bodies', async () => {
  const upload = (await provider.dispatch('caller-a', 'upload', { action: 'begin', size: 3 })) as {
    id: string;
  };
  await expect(
    provider.dispatch('caller-b', 'upload', {
      action: 'append',
      id: upload.id,
      offset: 0,
      data: 'YWJj',
    }),
  ).rejects.toThrow('Unknown');
  await expect(
    provider.dispatch('caller-a', 'upload', {
      action: 'append',
      id: upload.id,
      offset: 1,
      data: 'YWJj',
    }),
  ).rejects.toThrow('order');
  await expect(
    provider.dispatch('caller-a', 'upload', { action: 'finish', id: upload.id }),
  ).rejects.toThrow('Incomplete');
  await provider.dispatch('caller-a', 'upload', {
    action: 'append',
    id: upload.id,
    offset: 0,
    data: 'YWJj',
  });
  await provider.dispatch('caller-a', 'upload', { action: 'finish', id: upload.id });
  await provider.dispatch('caller-a', 'workspace.write', {
    id: 'request-test-1',
    path: '/generate',
    method: 'POST',
    uploadId: upload.id,
    headers: { 'content-type': 'application/octet-stream' },
  });
  const result = await completed('request-test-1');
  expect(received.toString()).toBe('abc');
  expect(result.headers['x-audio-path']).toBe('real-output.wav');
  expect(
    await provider.dispatch('caller-b', 'request.read', { id: 'request-test-1', offset: 0 }),
  ).toEqual({ state: 'unknown' });
  expect(await provider.dispatch('caller-b', 'request.stop', { id: 'request-test-1' })).toEqual({
    state: 'unknown',
  });
});
it('reads real response bytes in bounded ranges without repeating a request ID', async () => {
  await provider.dispatch('caller-a', 'workspace.read', {
    id: 'request-test-2',
    path: '/history',
    method: 'GET',
  });
  const first = await completed('request-test-2');
  expect(Buffer.from(first.data, 'base64')).toEqual(Buffer.alloc(131072, 7));
  const last = (await provider.dispatch('caller-a', 'request.read', {
    id: 'request-test-2',
    offset: first.nextOffset,
  })) as any;
  expect(Buffer.from(last.data, 'base64')).toEqual(Buffer.alloc(18928, 7));
  await expect(
    provider.dispatch('caller-a', 'workspace.read', {
      id: 'request-test-2',
      path: '/history',
      method: 'GET',
    }),
  ).rejects.toThrow('original');
  expect(requests).toBe(1);
  await provider.dispatch('caller-a', 'request.release', { id: 'request-test-2' });
  expect(
    await provider.dispatch('caller-a', 'request.read', { id: 'request-test-2', offset: 0 }),
  ).toEqual({ state: 'unknown' });
});
it('stops a real pending worker response and does not claim completion', async () => {
  await provider.dispatch('caller-a', 'workspace.read', {
    id: 'request-test-3',
    path: '/history?wait=1',
    method: 'GET',
  });
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(await provider.dispatch('caller-a', 'request.stop', { id: 'request-test-3' })).toEqual({
    state: 'canceled',
  });
  expect(
    (
      (await provider.dispatch('caller-a', 'request.read', {
        id: 'request-test-3',
        offset: 0,
      })) as any
    ).state,
  ).toBe('canceled');
});
it('fails operation permission and headers before contacting the worker', async () => {
  await expect(
    provider.dispatch('caller-a', 'workspace.read', {
      id: 'request-test-4',
      path: '/generate',
      method: 'POST',
    }),
  ).rejects.toThrow('permission');
  await expect(
    provider.dispatch('caller-a', 'workspace.read', {
      id: 'request-test-4',
      path: '/history',
      method: 'GET',
      headers: { authorization: 'secret' },
    }),
  ).rejects.toThrow('header');
  expect(requests).toBe(0);
});
