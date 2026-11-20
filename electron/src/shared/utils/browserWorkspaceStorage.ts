let namespace: string | undefined;
const isRemoteWorkspace = () =>
  typeof location !== 'undefined' &&
  (location.pathname === '/workspace.html' || location.pathname.endsWith('/workspace.html'));

/** This opaque partition label is data isolation, never authentication or server authorization. */
export function bindBrowserWorkspaceStorage(value: string) {
  if (namespace !== undefined || !/^[a-f0-9]{64}$/.test(value)) throw new Error('Invalid VoiceStudio browser workspace binding');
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
