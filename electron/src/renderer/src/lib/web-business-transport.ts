import { webBusinessCall } from './web-connection';
import {
  MAX_TRANSFER_BYTES,
  TRANSFER_CHUNK_BYTES,
  RESULT_CHUNK_BYTES,
  type BusinessResponse,
} from '../../../shared/web-business-contract';
const encode = (bytes: Uint8Array) => {
  let value = '';
  for (let i = 0; i < bytes.length; i += 8192)
    value += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(value);
};
const decode = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const pause = () => new Promise((resolve) => setTimeout(resolve, 150));

/** SW messages arrive only in their actual requesting document; each document has one captured parent port. */
export function installBusinessFetch() {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type !== 'voicestudio-business-fetch' || !event.ports[0]) return;
    const port = event.ports[0];
    const id = crypto.randomUUID();
    let stopped = false,
      offset = 0;
    let polling = false;
    let headerSent = false;
    let started = false;
    let submitted = false;
    let uploadId: string | undefined;
    const stopRequest = () =>
      webBusinessCall('request.stop', { id })
        .then(() => webBusinessCall('request.release', { id }))
        .catch(() => {});
    async function poll() {
      if (polling || stopped || !started) return;
      polling = true;
      try {
        while (!stopped) {
          const result = await webBusinessCall<BusinessResponse>('request.read', { id, offset });
          if (
            result.state === 'unknown' ||
            result.state === 'failed' ||
            result.state === 'canceled'
          )
            throw new Error(result.error || `VoiceStudio request ${result.state}`);
          if (result.status && !headerSent) {
            port.postMessage({ type: 'headers', status: result.status, headers: result.headers });
            headerSent = true;
          }
          if (result.data) {
            const bytes = decode(result.data);
            if (
              result.offset !== offset ||
              result.nextOffset !== offset + bytes.length ||
              bytes.length > RESULT_CHUNK_BYTES
            )
              throw new Error('Invalid VoiceStudio response range');
            offset += bytes.length;
            port.postMessage({ type: 'data', bytes: bytes.buffer }, [bytes.buffer]);
            break;
          }
          if (result.state === 'completed') {
            port.postMessage({ type: 'end' });
            await webBusinessCall('request.release', { id });
            stopped = true;
            break;
          }
          await pause();
        }
      } catch (cause) {
        stopped = true;
        port.postMessage({ type: 'error', error: String(cause) });
      } finally {
        polling = false;
      }
    }
    port.onmessage = (message) => {
      if (message.data?.type === 'pull') void poll();
      if (message.data?.type === 'cancel') {
        stopped = true;
        if (started) void stopRequest();
      }
    };
    port.start();
    void (async () => {
      try {
        const request = event.data;
        const bytes = new Uint8Array(request.body || new ArrayBuffer(0));
        if (bytes.length > MAX_TRANSFER_BYTES)
          throw new Error('VoiceStudio upload exceeds 512 MiB');
        if (bytes.length) {
          uploadId = (
            await webBusinessCall<{ id: string }>('upload', { action: 'begin', size: bytes.length })
          ).id;
          for (let position = 0; position < bytes.length; position += TRANSFER_CHUNK_BYTES) {
            if (stopped) return;
            await webBusinessCall('upload', {
              action: 'append',
              id: uploadId,
              offset: position,
              data: encode(bytes.subarray(position, position + TRANSFER_CHUNK_BYTES)),
            });
          }
          await webBusinessCall('upload', { action: 'finish', id: uploadId });
        }
        if (stopped) return;
        submitted = true;
        await webBusinessCall(request.method === 'GET' ? 'workspace.read' : 'workspace.write', {
          id,
          path: request.path,
          method: request.method,
          headers: request.headers,
          ...(uploadId ? { uploadId } : {}),
        });
        started = true;
        if (stopped) {
          await stopRequest();
          return;
        }
        await poll();
      } catch (cause) {
        port.postMessage({ type: 'error', error: String(cause) });
      } finally {
        if (uploadId && !submitted)
          await webBusinessCall('upload', { action: 'release', id: uploadId }).catch(() => {});
      }
    })();
  });
}

export type BusinessSocket = Pick<
  WebSocket,
  | 'onopen'
  | 'onclose'
  | 'onerror'
  | 'onmessage'
  | 'readyState'
  | 'bufferedAmount'
  | 'send'
  | 'close'
>;
/** Ordered bounded PCM/events over the public App integration; no worker socket URL leaves the PC. */
export class RemoteBusinessSocket implements BusinessSocket {
  onopen: WebSocket['onopen'] = null;
  onclose: WebSocket['onclose'] = null;
  onerror: WebSocket['onerror'] = null;
  onmessage: WebSocket['onmessage'] = null;
  readyState: WebSocket['readyState'] = WebSocket.CONNECTING;
  bufferedAmount = 0;
  private id = crypto.randomUUID();
  private sequence = 0;
  private readSequence = 0;
  private queue = Promise.resolve();
  private pending: Array<{ data?: string; eof?: boolean; size: number }> = [];
  private sending = false;
  constructor(url: URL) {
    void this.open(url);
  }
  private notify(handler: Function | null, event: Event) {
    handler?.call(this, event);
  }
  private async open(url: URL) {
    try {
      await webBusinessCall('socket.open', {
        id: this.id,
        channel: url.pathname.endsWith('/events') ? 'events' : 'transcribe',
        language: url.searchParams.get('language') || '',
        aec: url.searchParams.get('aec') === '1',
      });
      if (this.readyState === WebSocket.CLOSED) {
        await webBusinessCall('socket.close', { id: this.id });
        return;
      }
      this.readyState = WebSocket.OPEN;
      this.notify(this.onopen, new Event('open'));
      while (this.readyState === WebSocket.OPEN) {
        const result = await webBusinessCall<{
          messages: string[];
          closed: boolean;
          sequence: number;
        }>('socket.read', { id: this.id, sequence: this.readSequence });
        if (result.sequence !== this.readSequence + 1)
          throw new Error('Invalid VoiceStudio event sequence');
        this.readSequence = result.sequence;
        for (const data of result.messages)
          this.notify(this.onmessage, new MessageEvent('message', { data }));
        if (result.closed) {
          this.close();
          break;
        }
        await pause();
      }
    } catch {
      if (this.readyState !== WebSocket.CLOSED) {
        this.notify(this.onerror, new Event('error'));
        this.close();
      }
    }
  }
  send(data: string | ArrayBufferLike | Blob | ArrayBufferView) {
    if (this.readyState !== WebSocket.OPEN) throw new Error('VoiceStudio channel is not open');
    const eof = data === 'EOF';
    if (typeof data === 'string' && !eof) throw new Error('Unsupported dictation frame');
    const size = eof
      ? 0
      : data instanceof Blob
        ? data.size
        : ArrayBuffer.isView(data)
          ? data.byteLength
          : (data as ArrayBuffer).byteLength;
    if (size > TRANSFER_CHUNK_BYTES || this.bufferedAmount + size > 1024 * 1024)
      throw new Error('VoiceStudio dictation backpressure');
    if (data instanceof Blob) throw new Error('Dictation requires PCM frames');
    const bytes = eof
      ? undefined
      : new Uint8Array(
          ArrayBuffer.isView(data)
            ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
            : (data as ArrayBuffer),
        );
    this.bufferedAmount += size;
    this.pending.push({ ...(eof ? { eof: true } : { data: encode(bytes!) }), size });
    if (!this.sending) {
      this.sending = true;
      this.queue = this.drain();
    }
  }
  private async drain() {
    try {
      while (this.pending.length && this.readyState === WebSocket.OPEN) {
        // One carrier round trip can take longer than a microphone frame. Batch without merging AEC frame boundaries.
        await new Promise((resolve) => setTimeout(resolve, 60));
        const frames: typeof this.pending = [];
        let size = 0;
        while (
          this.pending.length &&
          frames.length < 16 &&
          size + this.pending[0].size <= TRANSFER_CHUNK_BYTES
        ) {
          const frame = this.pending.shift()!;
          frames.push(frame);
          size += frame.size;
        }
        const result = await webBusinessCall<{ sequence: number }>('socket.send', {
          id: this.id,
          sequence: this.sequence,
          frames: frames.map(({ size: _size, ...frame }) => frame),
        });
        if (result.sequence !== this.sequence + frames.length)
          throw new Error('Invalid dictation acknowledgement');
        this.sequence = result.sequence;
        this.bufferedAmount -= size;
      }
    } catch {
      this.notify(this.onerror, new Event('error'));
      this.readyState = WebSocket.CLOSED;
      this.notify(this.onclose, new CloseEvent('close'));
      void webBusinessCall('socket.close', { id: this.id }).catch(() => {});
    } finally {
      this.sending = false;
    }
  }
  close() {
    if (this.readyState === WebSocket.CLOSED) return;
    this.readyState = WebSocket.CLOSED;
    void this.queue.then(() => webBusinessCall('socket.close', { id: this.id })).catch(() => {});
    this.notify(this.onclose, new CloseEvent('close'));
  }
}
