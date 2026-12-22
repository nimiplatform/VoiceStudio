import './lib/random-uuid';
import { StrictMode, useEffect, useRef, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import {
  waitForNimiShell,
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
  const boundIdentityRef = useRef<string | null>(null);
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
      boundIdentityRef.current = null;
      disposePrivateWorkspaceState();
      if (active) {
        setAppComponent(null);
      }
    };

    const syncScope = async (shell: NimiShellElement) => {
      const { identity, runtime, view, revoked, issue } = shell.snapshot;
      if (revoked || identity.status !== 'signed-in' ||
          (runtime.status === 'disconnected' && runtime.reason) ||
          (carrier === 'mobile' && (issue || runtime.status === 'unavailable'))) {
        clearPrivateSubtree();
        return;
      }

      const accountId = identity.user?.accountId ?? '';
      const sameIdentity = boundIdentityRef.current === identity.viewKey;
      if (mountedWorkspaceRef.current) {
        if (boundAccountRef.current !== null && accountId && boundAccountRef.current !== accountId) {
          clearPrivateSubtree();
          window.location.reload();
          return;
        }
        // A suspended mobile session owns the editor by identity. Web retains
        // it only while the same admitted view is present, even without a scope.
        if (sameIdentity && (carrier === 'mobile' || activeViewKeyRef.current === view?.viewKey)) {
          return;
        }
        clearPrivateSubtree();
      }
      if (!view?.scope) {
        syncGenerationRef.current += 1;
        return;
      }

      const generation = ++syncGenerationRef.current;
      const partitionInput = accountId
        ? `${carrier}:account:${accountId}`
        : `${carrier}:view:${view.viewKey}`;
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
        activeViewKeyRef.current = view.viewKey;
        boundIdentityRef.current = identity.viewKey;
        if (accountId) {
          boundAccountRef.current = accountId;
        }
        setAppComponent(() => mod.App);
      }
    };

    const onStateChange = () => {
      if (attachedShell) {
        void syncScope(attachedShell);
      }
    };

    const onRevoked = clearPrivateSubtree;

    window.addEventListener('nimi:revoked', onRevoked);

    void waitForNimiShell()
      .then((shell) => {
        if (!active) return;
        attachedShell = shell;
        shell.addEventListener('nimi:scope-change', onStateChange);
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
      attachedShell?.removeEventListener('nimi:scope-change', onStateChange);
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
