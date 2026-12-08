import type { CapacitorConfig } from '@capacitor/cli';
import type { NimiRemoteAppConfig } from '@nimiplatform/app-shell';
import { resolveDevelopmentRealm } from '@nimiplatform/app-tools/development';

const realm = resolveDevelopmentRealm();
if (realm.name !== 'local') throw new Error('VoiceStudio Android has only a local test source. Select --realm local; official App Links are not admitted.');
export const mobileAccess: Omit<NimiRemoteAppConfig, 'fetch' | 'credentialMode'> = {
  appId: 'nimiplatform.voicestudio',
  clientId: 'nimiplatform.voicestudio.android.dev',
  realmEnvironmentId: realm.environmentId,
  realmBaseUrl: realm.apiOrigin,
  officialWebBaseUrl: realm.webOrigin,
  redirectUri: 'ai.nimi.apps.voicestudio.dev:/oauth/callback',
};
const config: CapacitorConfig = {
  appId: 'ai.nimi.apps.voicestudio.dev', appName: 'VoiceStudio', webDir: 'dist-mobile', loggingBehavior: 'none',
  server: { androidScheme: 'https' },
  android: { resolveServiceWorkerRequests: true, useLegacyBridge: false, minWebViewVersion: 120 },
  plugins: { NimiAppAccess: { realmBaseUrl: mobileAccess.realmBaseUrl, clientId: mobileAccess.clientId, redirectUri: mobileAccess.redirectUri } },
};
export default config;
