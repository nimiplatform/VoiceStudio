import { StrictMode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
// @nimi-authority: rule.nimi.platform.app-ecosystem.scaffold-web-carrier
import { createRoot } from 'react-dom/client';
import { useTranslation } from 'react-i18next';
import {
  NimiAppSessionProvider,
  NimiAccountControl,
  NimiAppAccessGate,
  useNimiAppSession,
  type NimiAppScope,
  type NimiAppSession,
} from '@nimiplatform/kit/auth/app';
import {
  NimiThemeProvider,
  TooltipProvider,
  Popover,
  PopoverTrigger,
  PopoverContent,
  Button,
} from '@nimiplatform/kit/ui';
import { BUSINESS_INTEGRATION_ID } from '../../shared/web-business-contract';
import { IdentityFiles } from './lib/identity-files';
import '@fontsource-variable/inter';
import './styles/globals.css';
import './styles/web.css';
import './i18n';

const RELEASE_BASE =
  typeof __NIMI_WEB_RELEASE_BASE__ === 'string' ? __NIMI_WEB_RELEASE_BASE__ : '';

function within<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason || new Error('VoiceStudio connection ended'));
    if (signal.aborted) {
      void promise.catch(() => {});
      stop();
      return;
    }
    signal.addEventListener('abort', stop, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

function Workspace({ scope, kind, files, saveFile }: {
  scope: NimiAppScope; kind: 'web' | 'android'; files: IdentityFiles;
  saveFile: (blob: Blob, name: string, signal: AbortSignal) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const frame = useRef<HTMLIFrameElement>(null);
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [available, setAvailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const control = new AbortController();
    const signal = AbortSignal.any([scope.signal, control.signal]);
    const view = scope.viewKey + ':' + attempt;
    let port: MessagePort | undefined;
    let selected = '';
    let storageNamespace = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const call = async (operation: string, input: unknown, pinned: string) => {
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(70_000)]);
      timeout.throwIfAborted();
      let result = await within(
        scope.client.integration.invoke({
          targetRef: pinned,
          operation,
          inputJson: JSON.stringify(input),
        }),
        timeout,
      );
      while (result.status === 'accepted') {
        await within(new Promise((resolve) => setTimeout(resolve, 150)), timeout);
        result = await within(scope.client.integration.getCall({ callId: result.callId }), timeout);
      }
      if (result.status !== 'completed') throw new Error(result.errorCode || result.status);
      return JSON.parse(result.resultJson);
    };
    const receive = (event: MessageEvent) => {
      if (
        event.origin !== location.origin ||
        event.source !== frame.current?.contentWindow ||
        event.data !== 'voicestudio-workspace-ready' ||
        port
      )
        return;
      const pinned = selected;
      if (!pinned) return;
      const channel = new MessageChannel();
      port = channel.port1;
      files.bind({ target: pinned, view, signal, send: (value) => port?.postMessage(value) });
      port.onmessage = (event) => {
        if (signal.aborted) return;
        const message = event.data;
        if (message.type === 'draft') { files.draft(message.key, message.value, view); return; }
        if (message.type === 'file-input') { files.input(message.key, message.enabled === true, view); return; }
        if (message.type === 'file-accepted') { files.accepted(message.id, view, message.error); return; }
        if (message.type === 'pick-files') {
          if (kind === 'android') try { files.choose(message.intent, view); } catch (cause) { setError(String(cause)); }
          return;
        }
        void (
          message.operation === 'client.download' && kind === 'android'
            ? saveFile(message.input.blob, message.input.name, signal)
            : call(message.operation, message.input, pinned)
        ).then(
          (result) => {
            if (!signal.aborted) port?.postMessage({ id: message.id, result });
          },
          (cause) => {
            port?.postMessage({ id: message.id, error: String(cause) });
            if (message.operation !== 'client.download') setError(String(cause));
          },
        );
      };
      port.start();
      frame.current!.contentWindow!.postMessage(
        { type: 'voicestudio-workspace-connect', storageNamespace, kind, drafts: files.snapshot(pinned) },
        location.origin,
        [channel.port2],
      );
    };
    window.addEventListener('message', receive);
    void (async () => {
      try {
        const catalog = await within(scope.client.integration.listCatalog(), signal);
        const matching = catalog.filter(item => item.integrationId === BUSINESS_INTEGRATION_ID);
        if (!matching.some(item => item.available)) throw new Error('VOICESTUDIO_PC_WORKSPACE_UNAVAILABLE');
        const providers = matching.filter(
          (item) =>
            item.integrationId === BUSINESS_INTEGRATION_ID &&
            item.available &&
            item.permittedOperations.includes('inspect'),
        );
        if (providers.length === 0) throw new Error('VOICESTUDIO_PC_WORKSPACE_NOT_PERMITTED');
        if (providers.length !== 1) throw new Error('VOICESTUDIO_PC_WORKSPACE_AMBIGUOUS');
        selected = providers[0].targetRef;
        const inspected = await call('inspect', {}, selected);
        if (inspected.stage !== 'ready')
          throw new Error('VOICESTUDIO_PC_WORKER_' + inspected.stage);
        if (!/^[a-f0-9]{64}$/.test(inspected.browserStorageNamespace))
          throw new Error('VOICESTUDIO_INVALID_WORKSPACE');
        storageNamespace = Array.from(
          new Uint8Array(
            await crypto.subtle.digest(
              'SHA-256',
              new TextEncoder().encode(inspected.browserStorageNamespace + '\0' + selected),
            ),
          ),
          (value) => value.toString(16).padStart(2, '0'),
        ).join('');
        await navigator.serviceWorker.register(`${RELEASE_BASE}/voicestudio-worker.js`, {
          scope: `${RELEASE_BASE}/`,
        });
        await navigator.serviceWorker.ready;
        signal.throwIfAborted();
        setTarget(selected);
        setError('');
        setAvailable(true);
        const inspect = async () => {
          try {
            const current = await call('inspect', {}, selected);
            if (current.stage !== 'ready')
              throw new Error('VOICESTUDIO_PC_WORKER_' + current.stage);
            if (!signal.aborted) setAvailable(true);
          } catch (cause) {
            if (!signal.aborted) {
              setAvailable(false);
              setError(String(cause));
            }
          }
          if (!signal.aborted) timer = setTimeout(() => void inspect(), 10000);
        };
        timer = setTimeout(() => void inspect(), 10000);
      } catch (cause) {
        if (!signal.aborted) setError(String(cause));
      }
    })();
    const ended = () => {
      port?.postMessage({ ended: true });
      port?.close();
      setAvailable(false);
      setError('VOICESTUDIO_PC_DISCONNECTED');
    };
    signal.addEventListener('abort', ended, { once: true });
    return () => {
      control.abort();
      if (timer) clearTimeout(timer);
      window.removeEventListener('message', receive);
    };
  }, [scope, attempt, kind, files, saveFile]);
  return (
    <div className="voicestudio-web-content">
      <p className="voicestudio-web-notice">{t(kind === 'android' ? 'nimi.mobile_workspace' : 'nimi.web_workspace')}</p>
      {error && (
        <div role="alert" className="voicestudio-web-error">
          <div><p>{error.includes('NOT_PERMITTED') ? t('nimi.integration_permission_required') : error.includes('WORKSPACE_UNAVAILABLE') ? t('nimi.pc_workspace_unavailable') : error}</p><details>
            <summary>{t('nimi.connection_details')}</summary>
            {error}
          </details></div>
          <button
            onClick={() => {
              setTarget('');
              setAttempt((value) => value + 1);
            }}
          >
            {t('common.retry')}
          </button>
        </div>
      )}
      {target && (
        <iframe
          ref={frame}
          key={target + ':' + attempt}
          src={`${RELEASE_BASE}/workspace.html`}
          title="VoiceStudio"
          allow="microphone"
          inert={!available}
        />
      )}
    </div>
  );
}
function IdentityWorkspace({ kind, identitySignal }: { kind: 'web' | 'android'; identitySignal: AbortSignal }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [files] = useState(() => new IdentityFiles(identitySignal, (intent) => {
    const element = input.current;
    if (!element) throw new Error('File selection is unavailable');
    element.accept = intent.accept; element.multiple = intent.multiple; element.click();
  }));
  const [delivery, setDelivery] = useState('');
  const [saveFile] = useState(() => async (blob: Blob, name: string, signal: AbortSignal) => {
    setDelivery(t('nimi.mobile_saving', { name }));
    try {
      const { deliverAndroidFile } = await import('./lib/android-download');
      const saved = await deliverAndroidFile(blob, name, signal);
      if (!identitySignal.aborted) setDelivery(t(saved.canceled ? 'nimi.mobile_save_canceled' : 'nimi.mobile_saved', { name }));
      return saved;
    } catch (cause) {
      if (!identitySignal.aborted) setDelivery(String(cause));
      throw cause;
    }
  });
  useSyncExternalStore(files.subscribe, files.getRevision);
  const selection = files.getSelection();
  useEffect(() => {
    const element = input.current;
    const canceled = () => files.canceled();
    element?.addEventListener('cancel', canceled);
    return () => element?.removeEventListener('cancel', canceled);
  }, [files]);
  return <>
    <input ref={input} type="file" hidden aria-label={t('nimi.mobile_file_picker')} onChange={(event) => {
      const chosen = Array.from(event.currentTarget.files || []);
      event.currentTarget.value = ''; files.selected(chosen);
    }} />
    {selection && <section className="voicestudio-file-selection" aria-live="polite">
      <strong>{selection.files.map(file => file.name).join(', ')}</strong>
      <p>{t(selection.state === 'unconfirmed' ? 'nimi.mobile_upload_unconfirmed' : 'nimi.mobile_file_retained')}</p>
      <div><Button disabled={!files.canDeliver()} onClick={() => files.deliver()}>{t('nimi.mobile_continue_upload')}</Button>
        <Button tone="secondary" disabled={selection.state === 'delivering'} onClick={() => files.discard()}>{t('nimi.mobile_discard_file')}</Button></div>
    </section>}
    {delivery && <p role="status" className="voicestudio-file-selection">{delivery}</p>}
    <NimiAppAccessGate title="VoiceStudio" language="en">
      {(scope) => <Workspace key={scope.viewKey} scope={scope} kind={kind} files={files} saveFile={saveFile} />}
    </NimiAppAccessGate>
  </>;
}
function AccountMenu() {
  const { snapshot } = useNimiAppSession();
  if (snapshot.identity.status !== 'signed-in') return null;
  const label = snapshot.identity.user?.displayName || 'Nimi';
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" tone="secondary" className="max-w-40 truncate" title={label}>
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-4">
        <NimiAccountControl hideSignedOut language="en" />
      </PopoverContent>
    </Popover>
  );
}
function Shell({ kind }: { kind: 'web' | 'android' }) {
  const { snapshot } = useNimiAppSession();
  const identity = snapshot.identity.status === 'signed-in' ? snapshot.identity : null;
  return (
    <div className="voicestudio-web-shell">
      <header>
        <strong>VoiceStudio</strong>
        <AccountMenu />
      </header>
      <NimiAppAccessGate title="VoiceStudio" language="en" requireRuntime={false}>
        {identity && <IdentityWorkspace key={identity.viewKey} kind={kind} identitySignal={identity.signal} />}
      </NimiAppAccessGate>
    </div>
  );
}
export function mountRemoteVoiceStudio(session: NimiAppSession, kind: 'web' | 'android') {
  document.body.classList.add('voicestudio-remote-host');
  const root = createRoot(document.getElementById('root')!);
  root.render(
    <StrictMode>
      <NimiThemeProvider accentPack="nimi-accent">
        <TooltipProvider>
          <NimiAppSessionProvider session={session}>
            <Shell kind={kind} />
          </NimiAppSessionProvider>
        </TooltipProvider>
      </NimiThemeProvider>
    </StrictMode>,
  );
  void session.start();
  return () => {
    root.unmount();
    session.dispose();
  };
}
