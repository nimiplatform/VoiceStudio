declare const __NIMI_CARRIER__: 'desktop' | 'web' | 'mobile' | undefined;

let namespace: string | undefined;
let remoteOverride: boolean | undefined;

const isRemoteWorkspace = () => {
  if (remoteOverride !== undefined) return remoteOverride;
  if (typeof __NIMI_CARRIER__ !== 'undefined') return __NIMI_CARRIER__ !== 'desktop';
  return false;
};

/** Enables strict per-account storage partitioning for remote Web/Mobile sessions. */
export function setRemoteWorkspaceStorageMode(enabled: boolean) {
  remoteOverride = enabled;
}

/** This opaque partition label is data isolation, never authentication or server authorization. */
export function bindBrowserWorkspaceStorage(value: string) {
  if (namespace !== undefined || !/^[a-f0-9]{64}$/.test(value)) {
    throw new Error('Invalid VoiceStudio browser workspace binding');
  }
  namespace = value;
}

export function workspaceStorageKey(key: string): string {
  if (!isRemoteWorkspace()) return key;
  if (!namespace) throw new Error('VoiceStudio browser workspace is not bound');
  return `voicestudio.web.${namespace}.${key}`;
}

export const workspaceLocalStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
  getItem: (key) => localStorage.getItem(workspaceStorageKey(key)),
  setItem: (key, value) => localStorage.setItem(workspaceStorageKey(key), value),
  removeItem: (key) => localStorage.removeItem(workspaceStorageKey(key)),
};
