import { getNimiShell } from '@nimiplatform/app-shell';
import { useEffect, useRef, useState } from 'react';

export interface UseTunnelMediaUrlOptions {
  onError?: (error: Error) => void;
}

export function isRemoteTunnelCarrier(): boolean {
  if (typeof __NIMI_CARRIER__ === 'string') {
    return __NIMI_CARRIER__ === 'web' || __NIMI_CARRIER__ === 'mobile';
  }
  return false;
}

function shouldFetchViaTunnel(url: string | undefined | null): url is string {
  return Boolean(url && isRemoteTunnelCarrier() && url.startsWith('/api/'));
}

/**
 * Resolves `/api/*` media URLs to revocable `blob:` object URLs on Web/Mobile
 * remote tunnel carriers so `<audio>`, `<video>`, and `<img>` elements route
 * through `@nimiplatform/app-shell`'s `window.fetch` DC2 tunnel.
 * On Desktop (and for non-`/api/` URLs such as `blob:`, `data:`, `http(s):`),
 * returns the input URL directly with zero overhead.
 */
export function useTunnelMediaUrl(
  url: string | undefined | null,
  options?: UseTunnelMediaUrlOptions,
): string | undefined {
  const needsTunnel = shouldFetchViaTunnel(url);
  const [resolved, setResolved] = useState<{ source: string; objectUrl: string } | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const onErrorRef = useRef(options?.onError);
  onErrorRef.current = options?.onError;

  useEffect(() => {
    if (!needsTunnel || !url) {
      setResolved(null);
      return;
    }

    const shell = getNimiShell();
    const initial = shell?.snapshot;
    if (!initial?.view || initial.revoked || initial.identity.status !== 'signed-in') {
      setResolved(null);
      return;
    }
    const identityKey = initial.identity.viewKey;
    const webViewKey = __NIMI_CARRIER__ === 'web' ? initial.view.viewKey : null;
    let retryOnReconnect = !initial.view.scope;
    let activeObjectUrl: string | null = null;
    const controller = new AbortController();

    const revoke = () => {
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
        activeObjectUrl = null;
      }
    };

    const onRevoked = () => {
      controller.abort();
      revoke();
      setResolved(null);
    };

    const onReconnect = () => {
      const snapshot = shell?.snapshot;
      if (!snapshot || snapshot.revoked ||
          snapshot.identity.status !== 'signed-in' || snapshot.identity.viewKey !== identityKey ||
          (webViewKey != null && webViewKey !== snapshot.view?.viewKey) ||
          (snapshot.runtime.status === 'disconnected' && snapshot.runtime.reason)) {
        onRevoked();
        return;
      }
      if (controller.signal.aborted || activeObjectUrl || !retryOnReconnect || !snapshot.view?.scope) return;
      retryOnReconnect = false;
      setRetryNonce((value) => value + 1);
    };

    window.addEventListener('nimi:revoked', onRevoked);
    window.addEventListener('nimi:state-change', onReconnect);
    window.addEventListener('nimi:scope-change', onReconnect);
    shell?.addEventListener('nimi:revoked', onRevoked);
    shell?.addEventListener('nimi:state-change', onReconnect);
    shell?.addEventListener('nimi:scope-change', onReconnect);

    setResolved(null);

    if (!retryOnReconnect) void window
      .fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Tunnel media request failed (${response.status})`);
        }
        return response.blob();
      })
      .then((blob) => {
        if (controller.signal.aborted) return;
        activeObjectUrl = URL.createObjectURL(blob);
        setResolved({ source: url, objectUrl: activeObjectUrl });
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          retryOnReconnect = true;
          setResolved(null);
          onErrorRef.current?.(err instanceof Error ? err : new Error(String(err)));
        }
      });

    return () => {
      controller.abort();
      window.removeEventListener('nimi:revoked', onRevoked);
      window.removeEventListener('nimi:state-change', onReconnect);
      window.removeEventListener('nimi:scope-change', onReconnect);
      shell?.removeEventListener('nimi:revoked', onRevoked);
      shell?.removeEventListener('nimi:state-change', onReconnect);
      shell?.removeEventListener('nimi:scope-change', onReconnect);
      revoke();
    };
  }, [needsTunnel, url, retryNonce]);

  if (!url) return undefined;
  if (!needsTunnel) return url;
  return resolved?.source === url ? resolved.objectUrl : undefined;
}
