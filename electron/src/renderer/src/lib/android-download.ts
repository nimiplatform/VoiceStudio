import { registerPlugin } from '@capacitor/core';
import { MAX_TRANSFER_BYTES, TRANSFER_CHUNK_BYTES } from '../../../shared/web-business-contract';

const files = registerPlugin<{
  beginExport(input: { name: string; mimeType: string; size: number }): Promise<{ id: string }>;
  appendExport(input: { id: string; offset: number; data: string }): Promise<{ received: number }>;
  saveExport(input: { id: string }): Promise<{ bytesWritten: number; name: string }>;
  abortExport(input: { id: string }): Promise<void>;
}>('VoiceStudioFiles');

/** Delivers authorized bytes locally; PC workflow and original assets remain on the PC. */
export async function deliverAndroidFile(blob: Blob, name: string, signal: AbortSignal) {
  if (
    !(blob instanceof Blob) ||
    typeof name !== 'string' ||
    !name ||
    name === '.' ||
    name === '..' ||
    /[/\\\0]/.test(name) ||
    name.length > 250 ||
    blob.size > MAX_TRANSFER_BYTES
  )
    throw new Error('Invalid VoiceStudio export');
  signal.throwIfAborted();
  const { id } = await files.beginExport({ name, mimeType: blob.type || 'application/octet-stream', size: blob.size });
  let choosing = false;
  try {
    for (let offset = 0; offset < blob.size; offset += TRANSFER_CHUNK_BYTES) {
      signal.throwIfAborted();
      const bytes = new Uint8Array(
        await blob.slice(offset, offset + TRANSFER_CHUNK_BYTES).arrayBuffer(),
      );
      let data = '';
      for (let i = 0; i < bytes.length; i += 8192)
        data += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const received = await files.appendExport({ id, offset, data: btoa(data) });
      if (received.received !== offset + bytes.length) throw new Error('Android file transfer was incomplete');
    }
    signal.throwIfAborted();
    // System Save may end the Runtime scope after all authorized bytes are local.
    // This local action never reconnects or replays a PC operation.
    choosing = true;
    const saved = await files.saveExport({ id });
    if (saved.bytesWritten !== blob.size) throw new Error('The selected file was not completely saved');
    return { canceled: false, bytesWritten: saved.bytesWritten };
  } catch (cause) {
    if (!choosing) await files.abortExport({ id }).catch(() => {});
    if ((cause as { code?: string }).code === 'VOICESTUDIO_EXPORT_CANCELED') return { canceled: true };
    throw cause;
  }
}
