import {
  createMobileNimiAppSession,
  ensureNimiShellMounted,
  installNimiShellPreload,
  type NimiRemoteAppConfig,
} from '@nimiplatform/app-shell/mobile';
import { mountRemoteShellFrame } from './remote-shell-frame';

declare const __NIMI_APP_MOBILE_CONFIG__: Omit<NimiRemoteAppConfig, 'fetch' | 'credentialMode'>;

if (
  !document.getElementById('nimi-shell-bootstrap') &&
  typeof __NIMI_APP_SHELL_BOOTSTRAP__ !== 'undefined'
) {
  const bootstrapScript = document.createElement('script');
  bootstrapScript.type = 'application/json';
  bootstrapScript.id = 'nimi-shell-bootstrap';
  bootstrapScript.textContent = JSON.stringify(__NIMI_APP_SHELL_BOOTSTRAP__);
  document.head.appendChild(bootstrapScript);
}

installNimiShellPreload(window);
const shell = ensureNimiShellMounted(document);
const session = createMobileNimiAppSession({
  ...__NIMI_APP_MOBILE_CONFIG__,
  enableTunnel: true,
  remoteAccess: __NIMI_APP_SHELL_BOOTSTRAP__?.remoteAccess,
});
shell?.attachSession(session, { autoStart: true });

const disposeFrame = mountRemoteShellFrame('mobile');
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposeFrame();
    session.dispose();
  });
}
