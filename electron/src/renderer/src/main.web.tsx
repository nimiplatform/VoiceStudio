import { createWebNimiAppSession, type NimiRemoteAppConfig } from '@nimiplatform/kit/auth/app/web';
import { mountRemoteVoiceStudio } from './remote-workspace';
declare const __NIMI_APP_WEB_CONFIG__: NimiRemoteAppConfig;
const dispose = mountRemoteVoiceStudio(createWebNimiAppSession(__NIMI_APP_WEB_CONFIG__), 'web');
if (import.meta.hot) import.meta.hot.dispose(dispose);
