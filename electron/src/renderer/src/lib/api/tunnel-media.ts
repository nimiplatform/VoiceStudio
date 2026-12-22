import { getNimiShell, type NimiScopeChangeReason } from '@nimiplatform/app-shell';
import { useEffect, useRef, useState } from 'react';

const REVOCATION_REASON_CODES = new Set([
  'RUNTIME_CLIENT_SOURCE_PAUSED',
  'RUNTIME_CLIENT_NOT_ADMITTED',
  'SOURCE_NOT_ALLOWED',
  'RUNTIME_CLIENT_CONTEXT_INVALID',
  'PRIMARY_RUNTIME_BINDING_CHANGED',
  'RUNTIME_CLIENT_SOURCE_CHANGED',
]);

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

    let cancelled = false;
    let revoked = false;
    let failed = false;
    let activeObjectUrl: string | null = null;
    const controller = new AbortController();

    const revoke = () => {
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
        activeObjectUrl = null;
      }
    };

    const onRevoked = () => {
      revoked = true;
      cancelled = true;
      failed = false;
      controller.abort();
      revoke();
      setResolved(null);
    };

    const onReconnect = (event: Event) => {
      const detail = (event as CustomEvent<{ reason?: NimiScopeChangeReason } | undefined>).detail;
      const snapshot = getNimiShell()?.snapshot;
      const reasonCode = snapshot?.issue?.reasonCode ?? '';
      if (
        snapshot?.pendingRevocation ||
        REVOCATION_REASON_CODES.has(reasonCode) ||
        detail?.reason === 'revoked'
      ) {
        onRevoked();
        return;
      }
      const runtimeReason =
        snapshot?.runtime?.status === 'disconnected' ? snapshot.runtime.reason : undefined;
      if (
        snapshot?.identity?.status === 'signed-out' ||
        runtimeReason === 'signed-out' ||
        runtimeReason === 'manual-disconnect' ||
        detail?.reason === 'signed-out' ||
        detail?.reason === 'manual-disconnect'
      ) {
        cancelled = true;
        failed = false;
        controller.abort();
        revoke();
        setResolved(null);
        return;
      }
      if (cancelled || revoked || activeObjectUrl || !failed) return;
      if (snapshot?.runtime?.status !== 'connected') return;
      failed = false;
      setRetryNonce((value) => value + 1);
    };

    const shell = getNimiShell();
    window.addEventListener('nimi:revoked', onRevoked);
    window.addEventListener('nimi:state-change', onReconnect);
    window.addEventListener('nimi:scope-change', onReconnect);
    shell?.addEventListener('nimi:revoked', onRevoked);
    shell?.addEventListener('nimi:state-change', onReconnect);
    shell?.addEventListener('nimi:scope-change', onReconnect);

    setResolved(null);

    void window
      .fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Tunnel media request failed (${response.status})`);
        }
        return response.blob();
      })
      .then((blob) => {
        if (cancelled || revoked || controller.signal.aborted) return;
        activeObjectUrl = URL.createObjectURL(blob);
        setResolved({ source: url, objectUrl: activeObjectUrl });
      })
      .catch((err: unknown) => {
        if (!cancelled && !revoked && !controller.signal.aborted) {
          failed = true;
          setResolved(null);
          onErrorRef.current?.(err instanceof Error ? err : new Error(String(err)));
        }
      });

    return () => {
      cancelled = true;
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
