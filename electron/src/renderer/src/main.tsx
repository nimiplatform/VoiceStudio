import './lib/random-uuid';
import { ensureNimiShellMounted } from '@nimiplatform/app-shell/runtime';
import { CaptureWidget } from './features/transcriptions/capture-widget';
import { SiteBrowserHost } from './features/browser/site-browser-host';
import { installConsoleCapture } from '@shared/utils/consoleBuffer';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './styles/globals.css';
import './i18n';
import './hooks/use-appearance';
import { App } from './app';
import { NIMI_AI_SLOTS, NIMI_APP_ID } from './lib/nimi-client';
import { installPreloadRecovery } from './lib/preload-recovery';
import { installGlobalErrorRecovery } from './lib/global-error-recovery';
import { installForeignDomGuard } from './lib/foreign-dom-guard';

installForeignDomGuard();
installConsoleCapture();
installGlobalErrorRecovery();
installPreloadRecovery();

const isCaptureWindow = window.location.hash === '#/capture';

if (!isCaptureWindow) {
  if (!document.getElementById('nimi-shell-bootstrap')) {
    const bootstrapScript = document.createElement('script');
    bootstrapScript.type = 'application/json';
    bootstrapScript.id = 'nimi-shell-bootstrap';
    bootstrapScript.textContent = JSON.stringify({
      appId: NIMI_APP_ID,
      slug: 'voicestudio',
      displayName: 'VoiceStudio',
      surfaceTone: 'dark',
      accessMode: 'auth-required',
      carrier: 'native',
      aiSlots: NIMI_AI_SLOTS,
    });
    document.head.appendChild(bootstrapScript);
  }
  ensureNimiShellMounted(document);
}

createRoot(document.getElementById('root')!).render(
  isCaptureWindow ? (
    <CaptureWidget />
  ) : (
    <StrictMode>
      <SiteBrowserHost>
        <App />
      </SiteBrowserHost>
    </StrictMode>
  ),
);
