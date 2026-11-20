import type { NimiAIConfigSnapshot } from '@nimiplatform/sdk/ai';
export const isWebWorkspace =
  typeof location !== 'undefined' && location.pathname === '/workspace.html';
let port: MessagePort | undefined;
let ended = false;
let carrier: 'web' | 'android' = 'web';
export const isAndroidWorkspace = () => carrier === 'android';
let sequence = 0;
let drafts: Record<string, unknown> = {};
const fileInputs = new Map<string, (files: File[]) => void>();
const canceledDeliveries = new Set<string>();
export function readWorkspaceDraft<T>(key: string) { return drafts[key] as T | undefined; }
export function workspaceUiMessage(message: unknown) {
  if (!port || ended) return;
  const value = message as { type?: string; key?: string; value?: unknown };
  if (value.type === 'draft' && typeof value.key === 'string') drafts[value.key] = value.value;
  port.postMessage(message);
}
export function registerWorkspaceInput(key: string, enabled: boolean, accept: (files: File[]) => void) {
  if (enabled) fileInputs.set(key, accept);
  workspaceUiMessage({ type: 'file-input', key, enabled });
  return () => { if (fileInputs.get(key) === accept) fileInputs.delete(key); workspaceUiMessage({ type: 'file-input', key, enabled: false }); };
}
const waiting = new Map<
  number,
  { resolve: (value: any) => void; reject: (error: Error) => void }
>();
export function bindWebWorkspace(connection: MessagePort, kind: 'web' | 'android' = 'web', initialDrafts: Record<string, unknown> = {}) {
  if (port) throw new Error('This workspace is already bound to its original connection');
  port = connection;
  carrier = kind;
  drafts = initialDrafts;
  port.onmessage = (event) => {
    if (event.data?.type === 'cancel-file-delivery') { canceledDeliveries.add(event.data.id); return; }
    if (event.data?.type === 'selected-files') {
      if (ended || canceledDeliveries.has(event.data.id)) return;
      try {
        const accept = fileInputs.get(event.data.key);
        if (!accept) throw new Error('Reopen the original file input');
        accept(event.data.files);
        workspaceUiMessage({ type: 'file-accepted', id: event.data.id });
      } catch (error) { workspaceUiMessage({ type: 'file-accepted', id: event.data.id, error: String(error) }); }
      return;
    }
    if (event.data?.ended) {
      ended = true;
      for (const pending of waiting.values())
        pending.reject(new Error('VoiceStudio PC connection ended'));
      waiting.clear();
      fileInputs.clear();
      port?.close();
      return;
    }
    const pending = waiting.get(event.data?.id);
    if (!pending) return;
    waiting.delete(event.data.id);
    if (event.data.error) pending.reject(new Error(event.data.error));
    else pending.resolve(event.data.result);
  };
  port.start();
}
export function webBusinessCall<T>(operation: string, input: unknown): Promise<T> {
  if (!port || ended) return Promise.reject(new Error('VoiceStudio PC connection unavailable'));
  const id = ++sequence;
  return new Promise<T>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    port!.postMessage({ id, operation, input });
  });
}
export async function readWebWorkspace() {
  return webBusinessCall<{ stage: string; configuration: NimiAIConfigSnapshot }>('inspect', {});
}
