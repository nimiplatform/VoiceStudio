// @nimi-authority: rule.nimi.sdks.feature-clients.integrations
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, appendFile, open, rm } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import type { NimiElectronAppBusinessServices } from '@nimiplatform/kit/shell/electron/main';
import type { BackendSupervisor } from './business-backend';
import { admittedBusinessPath } from './web-business-routes';
import {
  BUSINESS_INTEGRATION_ID,
  MAX_TRANSFER_BYTES,
  TRANSFER_CHUNK_BYTES,
  RESULT_CHUNK_BYTES,
  type BusinessResponse,
} from '../shared/web-business-contract';

type Upload = {
  owner: string;
  file: string;
  size: number;
  received: number;
  complete: boolean;
  inUse?: boolean;
};
type RequestRecord = {
  owner: string;
  file: string;
  size: number;
  state: BusinessResponse['state'];
  status?: number;
  headers?: Record<string, string>;
  control: AbortController;
  work: Promise<void>;
  error?: string;
};
type SocketRecord = {
  owner: string;
  socket: WebSocket;
  messages: string[];
  bytes: number;
  sequence: number;
  readSequence: number;
  closed: boolean;
  lastActivity: number;
};
const object = (properties: Record<string, unknown>, required: string[] = []) =>
  JSON.stringify({ type: 'object', additionalProperties: false, properties, required });
const id = { type: 'string', minLength: 8, maxLength: 80, pattern: '^[A-Za-z0-9-]+$' };
const number = { type: 'integer', minimum: 0, maximum: MAX_TRANSFER_BYTES };
const operation = (
  name: string,
  effect: string,
  properties: Record<string, unknown>,
  required: string[],
  description: string,
) => ({
  name,
  displayName: name,
  effect,
  inputSchemaJson: object(properties, required),
  outputSchemaJson: object({}, []).replace(
    '"additionalProperties":false',
    '"additionalProperties":true',
  ),
  description,
  supportsCancel: false,
  retryPolicy: 'none',
});

/** A permission to this provider grants the existing PC VoiceStudio workspace, including edits.
 * Transfer objects are caller-bound. No Host credential, arbitrary URL or Runtime method is exposed.
 */
export class WebBusinessProvider {
  private uploads = new Map<string, Upload>();
  private requests = new Map<string, RequestRecord>();
  private responseBytes = 0;
  private sockets = new Map<string, SocketRecord>();
  private closed = false;
  private activeCall: Promise<unknown> | undefined;
  private polling: Promise<void>;
  private socketSweep: ReturnType<typeof setInterval>;
  error = '';
  constructor(
    private services: NimiElectronAppBusinessServices,
    private backend: BackendSupervisor,
    private root: string,
    private reportError: (error: unknown) => void = () => {},
    private socketIdleMs = 60_000,
  ) {
    this.socketSweep = setInterval(
      () => this.expireIdleSockets(),
      Math.min(15_000, this.socketIdleMs / 2),
    );
    this.socketSweep.unref();
    this.polling = this.run();
  }
  private expireIdleSockets() {
    const now = Date.now();
    for (const [id, record] of this.sockets) {
      if (now - record.lastActivity < this.socketIdleMs) continue;
      record.socket.close();
      this.sockets.delete(id);
    }
  }
  private async run() {
    try {
      await mkdir(this.root, { recursive: true });
      await this.services.integration.registerProvider({
        integrationId: BUSINESS_INTEGRATION_ID,
        displayName: 'VoiceStudio PC workspace',
        skill:
          'Operate the existing VoiceStudio workspace on this PC: voices, projects, speech, transcription, dubbing, books and exports. Read permission exposes its library; write permission edits that same library and may run AI using the PC App configuration. Transfer IDs and request IDs belong to the Runtime-verified caller. Read existing requests after interruption; never replay uncertain work. PC system settings and native shortcuts remain in the PC App.',
        operations: [
          operation(
            'inspect',
            'read',
            {},
            [],
            'Read actual business worker readiness and PC App AI configuration.',
          ),
          operation(
            'upload',
            'write',
            {
              action: { type: 'string', enum: ['begin', 'append', 'finish', 'release'] },
              id,
              size: number,
              offset: number,
              data: { type: 'string', maxLength: 87384 },
            },
            ['action'],
            'Transfer a business request body up to 512 MiB in ordered 64 KiB chunks.',
          ),
          ...['read', 'write'].map((kind) =>
            operation(
              'workspace.' + kind,
              kind,
              {
                id,
                path: { type: 'string', maxLength: 4096 },
                method: {
                  type: 'string',
                  enum: kind === 'read' ? ['GET'] : ['POST', 'PUT', 'PATCH', 'DELETE'],
                },
                uploadId: id,
                headers: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    'content-type': { type: 'string', maxLength: 512 },
                    range: { type: 'string', maxLength: 128 },
                  },
                },
              },
              ['id', 'path', 'method'],
              'Start exactly one allowlisted VoiceStudio business request. No arbitrary URL, path, Runtime call or credential is accepted.',
            ),
          ),
          operation(
            'request.read',
            'read',
            { id, offset: number },
            ['id', 'offset'],
            'Read the original request status and up to 128 KiB of its actual response. Unknown is never success.',
          ),
          operation(
            'request.stop',
            'write',
            { id },
            ['id'],
            'Abort this caller’s request. Worker disconnect cancels the attached inference; independently admitted business Jobs keep their explicit cancel action.',
          ),
          operation(
            'request.release',
            'write',
            { id },
            ['id'],
            'Release delivered temporary response bytes without deleting voices, projects or output files.',
          ),
          operation(
            'socket.open',
            'write',
            {
              id,
              channel: { type: 'string', enum: ['events', 'transcribe'] },
              language: { type: 'string', maxLength: 32 },
              aec: { type: 'boolean' },
            },
            ['id', 'channel'],
            'Open only VoiceStudio workspace events or browser microphone dictation. Audio uses the existing PC ASR and cleanup settings.',
          ),
          operation(
            'socket.send',
            'write',
            {
              id,
              sequence: number,
              frames: {
                type: 'array',
                minItems: 1,
                maxItems: 16,
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    data: { type: 'string', maxLength: 87384 },
                    eof: { type: 'boolean' },
                  },
                },
              },
            },
            ['id', 'sequence', 'frames'],
            'Send an ordered batch of dictation frames or EOF once, at most 64 KiB. Frame boundaries and AEC tags are preserved; duplicate sequences fail without replay.',
          ),
          operation(
            'socket.read',
            'read',
            { id, sequence: number },
            ['id', 'sequence'],
            'Read ordered actual events from this caller’s socket.',
          ),
          operation(
            'socket.close',
            'write',
            { id },
            ['id'],
            'Close this caller’s event or dictation socket.',
          ),
        ],
      });
      while (!this.closed) {
        const batch = await this.services.integration.pollProvider({ waitMs: 25000 });
        for (const call of batch.calls) {
          if (this.closed) return;
          let resultJson = '{}',
            errorCode = '';
          try {
            this.activeCall = this.dispatch(
              call.consumerRef,
              call.operation,
              JSON.parse(call.inputJson),
            );
            resultJson = JSON.stringify(await this.activeCall);
          } catch (cause) {
            errorCode = 'VOICESTUDIO_BUSINESS_FAILED';
            this.error = cause instanceof Error ? cause.message : String(cause);
            resultJson = JSON.stringify({ error: this.error });
          } finally {
            this.activeCall = undefined;
          }
          if (!this.closed) {
            try {
              await this.services.integration.completeProvider({
                callId: call.callId,
                resultJson,
                errorCode,
              });
            } catch (cause) {
              this.error =
                String(cause); /* An uncertain delivery never repeats the business operation. */
            }
          }
        }
      }
    } catch (cause) {
      if (!this.closed) {
        this.error = String(cause);
        this.reportError(cause);
      }
    }
  }
  private owned<T extends { owner: string }>(map: Map<string, T>, owner: string, id: string): T {
    const value = map.get(id);
    if (!value || value.owner !== owner) throw new Error('Unknown VoiceStudio transfer');
    return value;
  }
  async dispatch(owner: string, operation: string, input: Record<string, any>): Promise<unknown> {
    if (this.closed || !owner) throw new Error('VoiceStudio PC connection ended');
    if (operation === 'inspect')
      return {
        stage: this.backend.status.stage,
        configuration: await this.services.aiConfig.get(),
        browserStorageNamespace: createHash('sha256').update(owner).digest('hex'),
      };
    if (operation === 'upload') {
      if (input.action === 'begin') {
        if (
          !Number.isSafeInteger(input.size) ||
          input.size < 1 ||
          input.size > MAX_TRANSFER_BYTES ||
          this.uploads.size >= 64 ||
          [...this.uploads.values()].reduce((n, v) => n + v.size, 0) + input.size >
            2 * MAX_TRANSFER_BYTES
        )
          throw new Error('VoiceStudio transfer capacity exceeded');
        const id = randomUUID();
        this.uploads.set(id, {
          owner,
          file: join(this.root, id),
          size: input.size,
          received: 0,
          complete: false,
        });
        return { id };
      }
      const upload = this.owned(this.uploads, owner, input.id);
      if (input.action === 'release') {
        if (upload.inUse) throw new Error('The request still owns this upload');
        await rm(upload.file, { force: true });
        this.uploads.delete(input.id);
        return { released: true };
      }
      if (input.action === 'finish') {
        if (upload.received !== upload.size) throw new Error('Incomplete upload');
        upload.complete = true;
        return { id: input.id };
      }
      if (input.action !== 'append' || upload.complete || input.offset !== upload.received)
        throw new Error('Invalid upload order');
      const bytes = this.decode(input.data);
      if (upload.received + bytes.length > upload.size)
        throw new Error('Upload exceeds declared size');
      await appendFile(upload.file, bytes);
      upload.received += bytes.length;
      return { received: upload.received };
    }
    if (operation === 'workspace.read' || operation === 'workspace.write') {
      const method = String(input.method);
      if ((operation === 'workspace.read') !== (method === 'GET'))
        throw new Error('Operation permission mismatch');
      const path = admittedBusinessPath(method, String(input.path));
      if (this.backend.status.stage !== 'ready')
        throw new Error('VoiceStudio PC worker is unavailable');
      if (this.requests.has(input.id) || this.requests.size >= 128)
        throw new Error('Read the original request or release finished transfers');
      const upload = input.uploadId ? this.owned(this.uploads, owner, input.uploadId) : undefined;
      if (upload && (!upload.complete || upload.inUse))
        throw new Error('Finish a new upload for this request');
      const headers = { ...this.backend.requestHeaders() };
      for (const [key, value] of Object.entries(input.headers || {})) {
        if (
          !['content-type', 'range'].includes(key) ||
          typeof value !== 'string' ||
          /[\r\n]/.test(value)
        )
          throw new Error('Unsupported business header');
        headers[key] = value;
      }
      const record: RequestRecord = {
        owner,
        file: join(this.root, randomUUID()),
        size: 0,
        state: 'pending',
        control: new AbortController(),
        work: Promise.resolve(),
      };
      this.requests.set(input.id, record);
      if (upload) upload.inUse = true;
      record.work = (async () => {
        try {
          const response = await fetch(this.backend.baseUrl + path, {
            method,
            headers,
            body: upload ? (createReadStream(upload.file) as never) : undefined,
            duplex: 'half',
            signal: record.control.signal,
            redirect: 'error',
          } as RequestInit);
          record.status = response.status;
          record.headers = {};
          for (const [key, value] of response.headers)
            if (
              [
                'content-type',
                'content-range',
                'accept-ranges',
                'content-disposition',
                'x-audio-id',
                'x-audio-path',
                'x-audio-duration',
                'x-gen-time',
              ].includes(key)
            )
              record.headers[key] = value;
          record.state = 'running';
          const reader = response.body?.getReader();
          if (reader)
            try {
              while (true) {
                const next = await reader.read();
                if (next.done) break;
                if (record.size + next.value.length > MAX_TRANSFER_BYTES)
                  throw new Error('Response exceeds 512 MiB transfer limit');
                if (this.responseBytes + next.value.length > 2 * MAX_TRANSFER_BYTES)
                  throw new Error('Release existing response transfers before reading more media');
                this.responseBytes += next.value.length;
                try {
                  await appendFile(record.file, next.value);
                } catch (cause) {
                  this.responseBytes -= next.value.length;
                  throw cause;
                }
                record.size += next.value.length;
              }
            } finally {
              await reader.cancel().catch(() => {});
              reader.releaseLock();
            }
          record.state = 'completed';
        } catch (cause) {
          record.state = record.control.signal.aborted ? 'canceled' : 'failed';
          record.error = cause instanceof Error ? cause.message : String(cause);
        } finally {
          if (upload) {
            this.uploads.delete(input.uploadId);
            await rm(upload.file, { force: true });
          }
        }
      })();
      return { id: input.id };
    }
    if (operation.startsWith('request.')) {
      const record = this.requests.get(input.id);
      if (!record || record.owner !== owner) return { state: 'unknown' };
      if (operation === 'request.stop') {
        record.control.abort();
        await record.work;
        return { state: record.state };
      }
      if (operation === 'request.release') {
        if (['running', 'pending'].includes(record.state))
          throw new Error('Request is still running');
        await record.work;
        await rm(record.file, { force: true });
        this.responseBytes -= record.size;
        this.requests.delete(input.id);
        return { released: true };
      }
      if (
        operation !== 'request.read' ||
        !Number.isSafeInteger(input.offset) ||
        input.offset < 0 ||
        input.offset > record.size
      )
        throw new Error('Invalid response range');
      const state = record.state;
      const size = Math.min(RESULT_CHUNK_BYTES, record.size - input.offset);
      let data = '';
      if (size) {
        const file = await open(record.file, 'r');
        try {
          const bytes = Buffer.alloc(size);
          const read = await file.read(bytes, 0, size, input.offset);
          if (read.bytesRead !== size) throw new Error('Incomplete response range');
          data = bytes.toString('base64');
        } finally {
          await file.close();
        }
      }
      return {
        state,
        status: record.status,
        headers: record.headers,
        offset: input.offset,
        nextOffset: input.offset + size,
        data,
        error: record.error,
      };
    }
    if (operation === 'socket.open') {
      if (this.sockets.has(input.id) || this.sockets.size >= 16)
        throw new Error('VoiceStudio socket capacity exceeded');
      const path =
        input.channel === 'events'
          ? '/ws/events'
          : input.channel === 'transcribe'
            ? '/ws/transcribe'
            : null;
      if (!path) throw new Error('Unknown VoiceStudio channel');
      const url = new URL(await this.backend.websocketUrl(path));
      if (input.channel === 'transcribe') {
        url.searchParams.set('pcm', '1');
        url.searchParams.set('sr', '16000');
        url.searchParams.set('language', input.language || '');
        if (input.aec) url.searchParams.set('aec', '1');
      }
      const socket = new WebSocket(url);
      const record: SocketRecord = {
        owner,
        socket,
        messages: [],
        bytes: 0,
        sequence: 0,
        readSequence: 0,
        closed: false,
        lastActivity: Date.now(),
      };
      this.sockets.set(input.id, record);
      socket.onmessage = (event) => {
        const data = String(event.data);
        if (record.bytes + Buffer.byteLength(JSON.stringify(data)) > 512 * 1024) {
          socket.close();
          record.closed = true;
          return;
        }
        record.messages.push(data);
        record.bytes += Buffer.byteLength(JSON.stringify(data));
      };
      socket.onclose = () => {
        record.closed = true;
      };
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          socket.close();
          reject(new Error('VoiceStudio channel timed out'));
        }, 10000);
        socket.onopen = () => {
          clearTimeout(timer);
          resolve();
        };
        socket.onerror = () => {
          clearTimeout(timer);
          reject(new Error('VoiceStudio channel unavailable'));
        };
      });
      return { id: input.id };
    }
    if (operation.startsWith('socket.')) {
      const record = this.owned(this.sockets, owner, input.id);
      if (operation === 'socket.close') {
        record.socket.close();
        this.sockets.delete(input.id);
        return { closed: true };
      }
      if (operation === 'socket.send') {
        if (
          input.sequence !== record.sequence ||
          record.socket.readyState !== WebSocket.OPEN ||
          record.socket.bufferedAmount > 1024 * 1024
        )
          throw new Error('Invalid dictation sequence');
        if (!Array.isArray(input.frames) || !input.frames.length || input.frames.length > 16)
          throw new Error('Invalid dictation batch');
        const frames = input.frames.map(
          (frame: { eof?: boolean; data?: string }, index: number) => {
            if (frame.eof) {
              if (index !== input.frames.length - 1 || frame.data)
                throw new Error('Invalid dictation EOF');
              return 'EOF' as const;
            }
            return this.decode(frame.data);
          },
        );
        if (
          frames.reduce(
            (total: number, frame: Buffer | string) =>
              total + (typeof frame === 'string' ? 0 : frame.length),
            0,
          ) > TRANSFER_CHUNK_BYTES
        )
          throw new Error('Dictation batch exceeds 64 KiB');
        for (const frame of frames) record.socket.send(frame);
        record.sequence += frames.length;
        record.lastActivity = Date.now();
        return { sequence: record.sequence };
      }
      if (operation === 'socket.read') {
        if (input.sequence !== record.readSequence) throw new Error('Invalid event sequence');
        record.lastActivity = Date.now();
        const messages = record.messages.splice(0);
        record.bytes = 0;
        record.readSequence++;
        return { messages, closed: record.closed, sequence: record.readSequence };
      }
    }
    throw new Error('Unknown VoiceStudio operation');
  }
  private decode(value: unknown) {
    if (
      typeof value !== 'string' ||
      value.length > 87384 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)
    )
      throw new Error('Invalid transfer chunk');
    const bytes = Buffer.from(value, 'base64');
    if (!bytes.length || bytes.length > TRANSFER_CHUNK_BYTES)
      throw new Error('Invalid transfer size');
    return bytes;
  }
  async close() {
    this.closed = true;
    clearInterval(this.socketSweep);
    for (const item of this.requests.values()) item.control.abort();
    for (const item of this.sockets.values()) item.socket.close();
    await this.activeCall?.catch(() => {});
    await Promise.all([...this.requests.values()].map((item) => item.work));
    // Only explicitly allocated temporary files; never recursively delete an App workspace.
    for (const item of [...this.requests.values(), ...this.uploads.values()])
      await rm(item.file, { force: true });
    this.requests.clear();
    this.uploads.clear();
    this.sockets.clear();
    void this.polling.catch(() => {});
  }
}
