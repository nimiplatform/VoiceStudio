// @vitest-environment node
import { createHash } from 'node:crypto';
import http, { type IncomingMessage, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import {
  REMOTE_TUNNEL_STREAM_KIND,
  matchTunnelRoute,
  sanitizeTunnelRouteRule,
} from '@nimiplatform/kit/shell/electron/main';
import {
  VOICESTUDIO_MANIFEST_TUNNEL_ROUTES,
  VOICESTUDIO_TUNNEL_ROUTES,
  createTunnelAuthForwarder,
  isAdmittedBackendHttpRequest,
  type TunnelAuthForwarder,
} from './tunnel-bridge';

function httpRequest(
  baseUrl: string,
  pathAndQuery: string,
  options: { method?: string; headers?: Record<string, string> } = {},
): Promise<{ status: number; body: string }> {
  return new Promise((resolveResponse, reject) => {
    const target = new URL(baseUrl);
    const req = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: pathAndQuery,
        method: options.method ?? 'GET',
        headers: options.headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () =>
          resolveResponse({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function rawWebSocketUpgrade(
  baseUrl: string,
  pathAndQuery: string,
): Promise<{ upgraded: boolean; statusCode: number; payload?: string }> {
  return new Promise((resolveUpgrade, reject) => {
    const target = new URL(baseUrl);
    const key = Buffer.from('0123456789abcdef').toString('base64');
    const req = http.request({
      hostname: target.hostname,
      port: target.port,
      path: pathAndQuery,
      method: 'GET',
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Key': key,
        'Sec-WebSocket-Version': '13',
      },
    });
    req.on('upgrade', (res, socket, head) => {
      const decodeTextFrame = (buf: Buffer): string | null => {
        if (buf.length < 2) return null;
        const len = buf[1]! & 0x7f;
        if (buf.length < 2 + len) return null;
        return buf.subarray(2, 2 + len).toString('utf8');
      };
      let buffer = Buffer.from(head);
      const immediate = decodeTextFrame(buffer);
      if (immediate !== null) {
        socket.destroy();
        resolveUpgrade({ upgraded: true, statusCode: res.statusCode ?? 101, payload: immediate });
        return;
      }
      socket.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, Buffer.from(chunk)]);
        const text = decodeTextFrame(buffer);
        if (text !== null) {
          socket.destroy();
          resolveUpgrade({ upgraded: true, statusCode: res.statusCode ?? 101, payload: text });
        }
      });
      socket.on('error', reject);
    });
    req.on('response', (res) => {
      res.resume();
      resolveUpgrade({ upgraded: false, statusCode: res.statusCode ?? 0 });
    });
    req.on('error', reject);
    req.end();
  });
}

describe('VoiceStudio tunnel-bridge forwarder', () => {
  let backendServer: Server;
  let forwarder: TunnelAuthForwarder;
  let lastHttpRequest: {
    method: string;
    url: string;
    headers: IncomingMessage['headers'];
    body: string;
  } | null;
  let lastWsUrl = '';
  let upgradedSockets: Set<Duplex>;

  beforeEach(async () => {
    lastHttpRequest = null;
    lastWsUrl = '';
    upgradedSockets = new Set();

    backendServer = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      lastHttpRequest = {
        method: req.method ?? '',
        url: req.url ?? '',
        headers: req.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      };
      if (req.headers['x-voicestudio-worker'] !== 'test-worker-secret') {
        res.writeHead(403, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ detail: 'forbidden' }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, path: req.url }));
    });

    backendServer.on('upgrade', (req, socket) => {
      lastWsUrl = req.url ?? '';
      if (!lastWsUrl.includes('worker_token=test-worker-secret')) {
        socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
        return;
      }
      upgradedSockets.add(socket);
      socket.on('close', () => upgradedSockets.delete(socket));
      const accept = createHash('sha1')
        .update(`${String(req.headers['sec-websocket-key'])}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
        .digest('base64');
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
      );
      const payload = Buffer.from('{"kind":"ping"}');
      socket.write(Buffer.concat([Buffer.from([0x81, payload.length]), payload]));
    });

    await new Promise<void>((resolveListen) => backendServer.listen(0, '127.0.0.1', resolveListen));
    const port = (backendServer.address() as AddressInfo).port;
    forwarder = await createTunnelAuthForwarder({
      targetOrigin: `http://127.0.0.1:${port}`,
      workerSecret: 'test-worker-secret',
    });
  });

  afterEach(async () => {
    await forwarder.close();
    for (const sock of upgradedSockets) sock.destroy();
    backendServer.closeAllConnections();
    await new Promise<void>((resolveClose) => backendServer.close(() => resolveClose()));
  });

  it('keeps manifest remote_access.routes 1:1 with VOICESTUDIO_MANIFEST_TUNNEL_ROUTES and matches exact/:param routes via Kit matchTunnelRoute', () => {
    expect(VOICESTUDIO_MANIFEST_TUNNEL_ROUTES.length).toBeLessThanOrEqual(128);
    for (const rule of VOICESTUDIO_TUNNEL_ROUTES) {
      expect(rule.path).not.toContain('*');
      expect(sanitizeTunnelRouteRule(rule)).not.toBeNull();
    }
    expect(
      matchTunnelRoute(VOICESTUDIO_TUNNEL_ROUTES, REMOTE_TUNNEL_STREAM_KIND.HTTP, 'GET', '/api/health'),
    ).toBe(true);
    expect(
      matchTunnelRoute(
        VOICESTUDIO_TUNNEL_ROUTES,
        REMOTE_TUNNEL_STREAM_KIND.HTTP,
        'GET',
        '/api/dub/tracks/job-42',
      ),
    ).toBe(true);
    expect(
      matchTunnelRoute(
        VOICESTUDIO_TUNNEL_ROUTES,
        REMOTE_TUNNEL_STREAM_KIND.WEBSOCKET,
        'GET',
        '/api/ws/transcribe?pcm=1',
      ),
    ).toBe(true);
    expect(
      matchTunnelRoute(
        VOICESTUDIO_TUNNEL_ROUTES,
        REMOTE_TUNNEL_STREAM_KIND.HTTP,
        'GET',
        '/api/system/info',
      ),
    ).toBe(false);

    const manifestPath = resolve(import.meta.dirname, '../../../nimi.app.yaml');
    const manifest = parseYaml(readFileSync(manifestPath, 'utf8')) as {
      remote_access?: { mode?: string; routes?: unknown[] };
    };
    expect(manifest.remote_access?.mode).toBe('pc-app-tunnel');
    expect(manifest.remote_access?.routes).toEqual(VOICESTUDIO_MANIFEST_TUNNEL_ROUTES);
  });

  it('strips /api prefix, injects X-VoiceStudio-Worker, and preserves /api/settings/* backend routes', async () => {
    const res1 = await httpRequest(forwarder.baseUrl, '/api/health');
    expect(res1.status).toBe(200);
    expect(JSON.parse(res1.body)).toEqual({ ok: true, path: '/health' });
    expect(lastHttpRequest?.headers['x-voicestudio-worker']).toBe('test-worker-secret');

    const res2 = await httpRequest(forwarder.baseUrl, '/api/api/settings/analytics');
    expect(res2.status).toBe(200);
    expect(JSON.parse(res2.body)).toEqual({ ok: true, path: '/api/settings/analytics' });

    const res3 = await httpRequest(forwarder.baseUrl, '/api/dub/tracks/job-42');
    expect(res3.status).toBe(200);
    expect(JSON.parse(res3.body)).toEqual({ ok: true, path: '/dub/tracks/job-42' });
  });

  it('rejects disallowed paths, non-allowlisted dub actions, traversal, and browser CSRF headers', async () => {
    for (const blocked of [
      '/api/system/info',
      '/api/system/set-env',
      '/api/dub/not-a-real-action/job-1',
      '/api/audio/../secret',
      '/api/profiles/a%2fconsent',
      '/health',
    ]) {
      const response = await httpRequest(forwarder.baseUrl, blocked);
      expect(response.status).toBe(403);
    }

    expect(isAdmittedBackendHttpRequest('POST', '/system/set-env')).toBe(false);
    expect(isAdmittedBackendHttpRequest('GET', '/dub/tracks/job-1')).toBe(true);

    const originBlocked = await httpRequest(forwarder.baseUrl, '/api/health', {
      headers: { origin: 'https://evil.example' },
    });
    expect(originBlocked.status).toBe(403);

    const fetchSiteBlocked = await httpRequest(forwarder.baseUrl, '/api/health', {
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect(fetchSiteBlocked.status).toBe(403);
  });

  it('upgrades /api/ws/events and /api/ws/transcribe with injected worker_token and strips forged tokens', async () => {
    const result = await rawWebSocketUpgrade(
      forwarder.baseUrl,
      '/api/ws/transcribe?pcm=1&sr=16000&language=en&worker_token=forged',
    );
    expect(result.upgraded).toBe(true);
    expect(result.statusCode).toBe(101);
    expect(result.payload).toBe('{"kind":"ping"}');
    expect(lastWsUrl).toContain('/ws/transcribe?');
    expect(lastWsUrl).toContain('pcm=1');
    expect(lastWsUrl).toContain('sr=16000');
    expect(lastWsUrl).toContain('language=en');
    expect(lastWsUrl).toContain('worker_token=test-worker-secret');
    expect(lastWsUrl).not.toContain('worker_token=forged');
  });

  it('rejects disallowed WebSocket paths', async () => {
    const result = await rawWebSocketUpgrade(forwarder.baseUrl, '/api/ws/tts');
    expect(result.upgraded).toBe(false);
    expect(result.statusCode).toBe(403);
  });
});
