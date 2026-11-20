/** VoiceStudio business data only; no arbitrary URL, filesystem, Host or Runtime operation. */
export const BUSINESS_INTEGRATION_ID = 'voicestudio.workspace.v2';
export const MAX_TRANSFER_BYTES = 512 * 1024 * 1024;
export const TRANSFER_CHUNK_BYTES = 64 * 1024;
export const RESULT_CHUNK_BYTES = 128 * 1024;

export type BusinessResponse = {
  state: 'pending' | 'running' | 'completed' | 'failed' | 'canceled' | 'unknown';
  status?: number;
  headers?: Record<string, string>;
  offset?: number;
  nextOffset?: number;
  data?: string;
  error?: string;
};
