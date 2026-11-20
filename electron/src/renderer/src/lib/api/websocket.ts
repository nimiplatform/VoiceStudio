import { getBridge } from '@/components/bridge';
import { isWebWorkspace } from '../web-connection';
import { RemoteBusinessSocket, type BusinessSocket } from '../web-business-transport';
import { getBackendStatusSnapshot, type BackendStatus } from '@/hooks/use-backend-status';

export type BackendWebSocketPath = '/ws/events' | '/ws/transcribe' | '/ws/tts';
export type { BusinessSocket };
export function createBackendSocket(url: string | URL): BusinessSocket {
  return isWebWorkspace ? new RemoteBusinessSocket(new URL(url)) : new WebSocket(url);
}

/** Resolve through main for packaged/authenticated remote sessions and Vite in local development. */
export async function backendWebSocketUrl(
  path: BackendWebSocketPath,
  status?: BackendStatus,
): Promise<string> {
  const backend = status || getBackendStatusSnapshot();
  const bridge = getBridge();
  const mainOwned = Boolean(bridge);
  const raw =
    bridge && mainOwned
      ? await bridge.backend.websocketUrl(path)
      : new URL(
          mainOwned && backend.baseUrl ? path : '/api' + path,
          mainOwned ? backend.baseUrl || window.location.href : window.location.href,
        ).toString();
  const url = new URL(raw);
  if (url.protocol === 'https:') url.protocol = 'wss:';
  else if (url.protocol === 'http:') url.protocol = 'ws:';
  return url.toString();
}
