import {
  createMobileNimiAppSession,
  ensureNimiShellMounted,
  installNimiShellPreload,
  type NimiRemoteAppConfig,
} from '@nimiplatform/app-shell/mobile';
import type { NimiTunnelRouteRule } from '@nimiplatform/app-shell';
import { NIMI_AI_SLOTS, NIMI_APP_ID } from './lib/nimi-client';
import { mountRemoteShellFrame } from './remote-shell-frame';

declare const __NIMI_APP_MOBILE_CONFIG__: Omit<NimiRemoteAppConfig, 'fetch' | 'credentialMode'>;
declare const __VOICESTUDIO_TUNNEL_ROUTES__: readonly NimiTunnelRouteRule[];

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
    carrier: 'mobile',
    aiSlots: NIMI_AI_SLOTS,
    remoteAccess: {
      mode: 'pc-app-tunnel',
      routes: __VOICESTUDIO_TUNNEL_ROUTES__,
    },
    clientId: __NIMI_APP_MOBILE_CONFIG__.clientId,
    realmBaseUrl: __NIMI_APP_MOBILE_CONFIG__.realmBaseUrl,
    officialWebBaseUrl: __NIMI_APP_MOBILE_CONFIG__.officialWebBaseUrl,
    realmEnvironmentId: __NIMI_APP_MOBILE_CONFIG__.realmEnvironmentId,
    redirectUri: __NIMI_APP_MOBILE_CONFIG__.redirectUri,
  });
  document.head.appendChild(bootstrapScript);
}

installNimiShellPreload(window);
const shell = ensureNimiShellMounted(document);
const session = createMobileNimiAppSession({
  ...__NIMI_APP_MOBILE_CONFIG__,
  enableTunnel: true,
  remoteAccess: {
    mode: 'pc-app-tunnel',
    routes: __VOICESTUDIO_TUNNEL_ROUTES__,
  },
});
shell?.attachSession(session, { autoStart: true });

const disposeFrame = mountRemoteShellFrame('mobile');
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposeFrame();
    session.dispose();
  });
}
