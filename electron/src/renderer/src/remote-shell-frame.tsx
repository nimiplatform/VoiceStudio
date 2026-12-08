import './lib/random-uuid';
import { StrictMode, useEffect, useRef, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { waitForNimiShell, type NimiShellElement } from '@nimiplatform/app-shell';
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
import { installPreloadRecovery } from './lib/preload-recovery';
import { installGlobalErrorRecovery } from './lib/global-error-recovery';
import { installForeignDomGuard } from './lib/foreign-dom-guard';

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

export function RemoteShellFrame({ carrier }: { carrier: 'web' | 'mobile' }) {
  const { t } = useTranslation();
  const [AppComponent, setAppComponent] = useState<ComponentType | null>(null);
  const boundHashRef = useRef<string | null>(null);
  const mountedWorkspaceRef = useRef(false);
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
      if (active) {
        setAppComponent(null);
      }
    };

    const syncScope = async (shell: NimiShellElement) => {
      const generation = ++syncGenerationRef.current;
      const snapshot = shell.snapshot;
      const signedIn = snapshot.identity.status === 'signed-in';
      const revokedOrPaused =
        snapshot.pendingRevocation ||
        REVOCATION_REASON_CODES.has(snapshot.issue?.reasonCode ?? '');
      const hasAuthorizedView =
        signedIn &&
        !revokedOrPaused &&
        (carrier === 'web' ? snapshot.webView !== null : true);

      if (!hasAuthorizedView) {
        clearPrivateSubtree();
        return;
      }

      // Wait for initial connection/view before first mount, while preserving
      // an already-mounted workspace across transient runtime reconnects.
      if (!shell.scope && !snapshot.webView && !mountedWorkspaceRef.current) {
        return;
      }

      const stableViewKey = snapshot.webView?.viewKey ?? snapshot.identity.viewKey;
      const accountId = snapshot.identity.user?.accountId ?? '';
      const partitionHash = await hashPartitionKey(`${carrier}:${stableViewKey}:${accountId}`);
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
        setAppComponent(() => mod.App);
      }
    };

    const onScopeChange = () => {
      if (attachedShell) {
        void syncScope(attachedShell);
      }
    };

    const onRevoked = () => {
      clearPrivateSubtree();
    };

    window.addEventListener('nimi:revoked', onRevoked);

    void waitForNimiShell()
      .then((shell) => {
        if (!active) return;
        attachedShell = shell;
        shell.addEventListener('nimi:scope-change', onScopeChange);
        shell.addEventListener('nimi:state-change', onScopeChange);
        shell.addEventListener('nimi:revoked', onRevoked);
        void syncScope(shell);
      })
      .catch(() => {});

    return () => {
      active = false;
      syncGenerationRef.current += 1;
      window.removeEventListener('nimi:revoked', onRevoked);
      attachedShell?.removeEventListener('nimi:scope-change', onScopeChange);
      attachedShell?.removeEventListener('nimi:state-change', onScopeChange);
      attachedShell?.removeEventListener('nimi:revoked', onRevoked);
    };
  }, [carrier]);

  return (
    <div className="voicestudio-web-shell">
      <header className="voicestudio-web-bar">
        <strong>{t('app.name')}</strong>
        <div className="voicestudio-web-bar-actions">
          <nimi-model-pill slot-id="speech" />
          <nimi-status-pill variant="pill" align="end" />
        </div>
      </header>
      <p className="voicestudio-web-notice">
        {t(carrier === 'mobile' ? 'nimi.mobile_workspace' : 'nimi.web_workspace')}
      </p>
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
