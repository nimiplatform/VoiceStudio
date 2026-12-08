import { getNimiShell } from '@nimiplatform/app-shell';

export type VoiceStudioCarrier = 'desktop' | 'web' | 'mobile';

function detectCarrier(): VoiceStudioCarrier {
  if (typeof __NIMI_CARRIER__ === 'string') {
    if (__NIMI_CARRIER__ === 'web' || __NIMI_CARRIER__ === 'mobile') return __NIMI_CARRIER__;
  }
  return 'desktop';
}

export const nimiCarrier: VoiceStudioCarrier = detectCarrier();
export const isWebWorkspace = nimiCarrier === 'web' || nimiCarrier === 'mobile';
export const isAndroidWorkspace = () => nimiCarrier === 'mobile';

export function workspaceConnected(): boolean {
  if (!isWebWorkspace) return true;
  return Boolean(getNimiShell()?.scope);
}

export function subscribeWorkspaceConnection(listener: () => void): () => void {
  if (!isWebWorkspace || typeof window === 'undefined') {
    return () => {};
  }
  const onUpdate = () => listener();
  window.addEventListener('nimi:scope-change', onUpdate);
  window.addEventListener('nimi:state-change', onUpdate);
  return () => {
    window.removeEventListener('nimi:scope-change', onUpdate);
    window.removeEventListener('nimi:state-change', onUpdate);
  };
}
