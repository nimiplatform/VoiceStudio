import './lib/random-uuid';
import { StrictMode, useEffect, useRef, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import {
  waitForNimiShell,
  type NimiScopeChangeReason,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import { useTranslation } from 'react-i18next';
import {
  bindBrowserWorkspaceStorage,
  setRemoteWorkspaceStorageMode,
} from '@shared/utils/browserWorkspaceStorage';
import { installConsoleCapture } from '@shared/utils/consoleBuffer';
import '@fontsource-variable/inter';
import './styles/globals.css';
import './styles/web.css';
import './i18n';
import './hooks/use-appearance';
import { stopActivePlayback } from './lib/audio/playback';
import { installPreloadRecovery } from './lib/preload-recovery';
import { installGlobalErrorRecovery } from './lib/global-error-recovery';
import { installForeignDomGuard } from './lib/foreign-dom-guard';
import { queryClient } from './lib/query';
import { closeDock } from './lib/store/now-playing';
import { clearLatestOutput } from './lib/store/output';

setRemoteWorkspaceStorageMode(true);
installForeignDomGuard();
installConsoleCapture();
installGlobalErrorRecovery();
installPreloadRecovery();

async function hashPartitionKey(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic 64-hex fallback only for non-secure test/dev environments lacking SubtleCrypto.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (const byte of bytes) {
    h1 = Math.imul(h1 ^ byte, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (byte + 31), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`.repeat(4);
}

const REVOCATION_REASON_CODES = new Set([
  'RUNTIME_CLIENT_SOURCE_PAUSED',
  'RUNTIME_CLIENT_NOT_ADMITTED',
  'SOURCE_NOT_ALLOWED',
  'RUNTIME_CLIENT_CONTEXT_INVALID',
  'PRIMARY_RUNTIME_BINDING_CHANGED',
  'RUNTIME_CLIENT_SOURCE_CHANGED',
]);

type ScopeChangeDetail = {
  readonly scope?: unknown;
  readonly viewKey?: string | null;
  readonly retained?: boolean;
  readonly reason?: NimiScopeChangeReason;
};

export function resolveStableViewKey(
  shell: Pick<NimiShellElement, 'scope' | 'snapshot'>,
  detailViewKey?: string | null,
): string | null {
  return detailViewKey ?? shell.snapshot?.webView?.viewKey ?? shell.scope?.viewKey ?? null;
}

function disposePrivateWorkspaceState() {
  stopActivePlayback();
  closeDock();
  clearLatestOutput();
  void queryClient.cancelQueries().catch(() => {});
  queryClient.clear();
}

export function RemoteShellFrame({ carrier }: { carrier: 'web' | 'mobile' }) {
  const { t } = useTranslation();
  const [AppComponent, setAppComponent] = useState<ComponentType | null>(null);
  const boundHashRef = useRef<string | null>(null);
  const boundAccountRef = useRef<string | null>(null);
  const activeViewKeyRef = useRef<string | null>(null);
  const mountedWorkspaceRef = useRef(false);
  const revokedLatchedRef = useRef(false);
  const syncGenerationRef = useRef(0);

  useEffect(() => {
    document.body.classList.add('voicestudio-web-workspace');
    return () => {
      document.body.classList.remove('voicestudio-web-workspace');
    };
  }, []);

  useEffect(() => {
    let active = true;
    let attachedShell: NimiShellElement | null = null;

    const clearPrivateSubtree = () => {
      syncGenerationRef.current += 1;
      mountedWorkspaceRef.current = false;
      activeViewKeyRef.current = null;
      disposePrivateWorkspaceState();
      if (active) {
        setAppComponent(null);
      }
    };

    const syncScope = async (shell: NimiShellElement, scopeDetail?: ScopeChangeDetail) => {
      const snapshot = shell.snapshot;
      const reasonCode = snapshot.issue?.reasonCode ?? '';
      const hasRevocationSignal =
        snapshot.pendingRevocation ||
        REVOCATION_REASON_CODES.has(reasonCode) ||
        scopeDetail?.reason === 'revoked';

      // Check pendingRevocation and revocation reason codes FIRST so a failed
      // sign-out with pendingRevocation never clears the revocation latch.
      if (hasRevocationSignal) {
        revokedLatchedRef.current = true;
        clearPrivateSubtree();
        return;
      }

      const runtimeReason =
        snapshot.runtime.status === 'disconnected' ? snapshot.runtime.reason : undefined;
      const isExplicitSignedOut =
        snapshot.identity.status === 'signed-out' ||
        runtimeReason === 'signed-out' ||
        scopeDetail?.reason === 'signed-out';

      if (isExplicitSignedOut) {
        revokedLatchedRef.current = false;
        clearPrivateSubtree();
        return;
      }

      const isManualDisconnect =
        runtimeReason === 'manual-disconnect' || scopeDetail?.reason === 'manual-disconnect';

      if (isManualDisconnect || snapshot.identity.status !== 'signed-in') {
        clearPrivateSubtree();
        return;
      }

      const freshlyConnected =
        snapshot.runtime.status === 'connected' &&
        shell.scope !== null &&
        !snapshot.issue &&
        (carrier !== 'web' || snapshot.webView !== null);

      if (revokedLatchedRef.current) {
        if (!freshlyConnected) {
          clearPrivateSubtree();
          return;
        }
        revokedLatchedRef.current = false;
      }

      if (carrier === 'mobile') {
        // Mobile has no webView retention; retire immediately on any runtime
        // issue or unavailable state, while preserving background suspend
        // (`session-changed`) when already mounted.
        if (snapshot.issue !== null || snapshot.runtime.status === 'unavailable') {
          clearPrivateSubtree();
          return;
        }
        if (!shell.scope) {
          return;
        }
      } else {
        if (snapshot.webView === null) {
          clearPrivateSubtree();
          return;
        }
        // Wait for initial connection before first mount, while preserving
        // an already-mounted workspace across transient runtime reconnects.
        if (!shell.scope && !mountedWorkspaceRef.current) {
          return;
        }
      }

      const stableViewKey = resolveStableViewKey(shell, scopeDetail?.viewKey);
      const accountId = snapshot.identity.user?.accountId ?? '';

      if (mountedWorkspaceRef.current) {
        if (boundAccountRef.current !== null && accountId && boundAccountRef.current !== accountId) {
          window.location.reload();
          return;
        }
        if (carrier === 'mobile') {
          if (stableViewKey !== null) {
            activeViewKeyRef.current = stableViewKey;
          }
          return;
        }
        if (activeViewKeyRef.current === stableViewKey) {
          return;
        }
        // Web switched to a different admitted view for the same account: reset private state.
        disposePrivateWorkspaceState();
      }

      const generation = ++syncGenerationRef.current;
      const partitionInput = accountId
        ? `${carrier}:account:${accountId}`
        : `${carrier}:view:${stableViewKey ?? 'anonymous'}`;
      const partitionHash = await hashPartitionKey(partitionInput);
      if (!active || generation !== syncGenerationRef.current) return;

      if (boundHashRef.current === null) {
        bindBrowserWorkspaceStorage(partitionHash);
        boundHashRef.current = partitionHash;
      } else if (boundHashRef.current !== partitionHash) {
        window.location.reload();
        return;
      }

      const mod = await import('./app');
      if (active && generation === syncGenerationRef.current) {
        mountedWorkspaceRef.current = true;
        activeViewKeyRef.current = stableViewKey;
        if (accountId) {
          boundAccountRef.current = accountId;
        }
        setAppComponent(() => mod.App);
      }
    };

    const onScopeChange = (event: Event) => {
      if (attachedShell) {
        const detail = (event as CustomEvent<ScopeChangeDetail | undefined>).detail;
        void syncScope(attachedShell, detail);
      }
    };

    const onStateChange = () => {
      if (attachedShell) {
        void syncScope(attachedShell);
      }
    };

    const onRevoked = () => {
      revokedLatchedRef.current = true;
      clearPrivateSubtree();
    };

    window.addEventListener('nimi:revoked', onRevoked);

    void waitForNimiShell()
      .then((shell) => {
        if (!active) return;
        attachedShell = shell;
        shell.addEventListener('nimi:scope-change', onScopeChange);
        shell.addEventListener('nimi:state-change', onStateChange);
        shell.addEventListener('nimi:revoked', onRevoked);
        void syncScope(shell);
      })
      .catch(() => {});

    return () => {
      active = false;
      syncGenerationRef.current += 1;
      disposePrivateWorkspaceState();
      window.removeEventListener('nimi:revoked', onRevoked);
      attachedShell?.removeEventListener('nimi:scope-change', onScopeChange);
      attachedShell?.removeEventListener('nimi:state-change', onStateChange);
      attachedShell?.removeEventListener('nimi:revoked', onRevoked);
    };
  }, [carrier]);

  return (
    <div className="voicestudio-web-shell">
      {!AppComponent && (
        <p className="voicestudio-web-notice" role="status">
          {t(carrier === 'mobile' ? 'nimi.mobile_workspace' : 'nimi.web_workspace')}
        </p>
      )}
      <div className="voicestudio-web-content">
        {AppComponent ? <AppComponent /> : null}
      </div>
    </div>
  );
}

export function mountRemoteShellFrame(carrier: 'web' | 'mobile'): () => void {
  const root = createRoot(document.getElementById('root')!);
  root.render(
    <StrictMode>
      <RemoteShellFrame carrier={carrier} />
    </StrictMode>,
  );
  return () => {
    root.unmount();
  };
}
