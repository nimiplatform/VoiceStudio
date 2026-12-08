import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  localStorage.clear();
  vi.resetModules();
});
const load = () => import('@shared/utils/browserWorkspaceStorage');
it('preserves the exact native keys and old records', async () => {
  localStorage.setItem('voicestudio.clone.settings.v1', 'original');
  const store = await load();
  expect(store.workspaceLocalStorage.getItem('voicestudio.clone.settings.v1')).toBe('original');
  store.workspaceLocalStorage.setItem('omni_transcriptions', 'native');
  expect(localStorage.getItem('omni_transcriptions')).toBe('native');
});
it('fails closed before Web binding and rejects rebinding to another account', async () => {
  const store = await load();
  store.setRemoteWorkspaceStorageMode(true);
  expect(() => store.workspaceLocalStorage.getItem('draft')).toThrow('not bound');
  store.bindBrowserWorkspaceStorage('a'.repeat(64));
  store.workspaceLocalStorage.setItem('draft', 'first account');
  expect(() => store.bindBrowserWorkspaceStorage('b'.repeat(64))).toThrow('binding');
  expect(store.workspaceLocalStorage.getItem('draft')).toBe('first account');
});
it('isolates accounts and target PCs while retaining the same caller’s saved drafts after reconnect', async () => {
  let store = await load();
  store.setRemoteWorkspaceStorageMode(true);
  store.bindBrowserWorkspaceStorage('a'.repeat(64));
  store.workspaceLocalStorage.setItem('draft', 'retained draft');
  const firstDb = store.workspaceStorageKey('projects');
  vi.resetModules();
  store = await load();
  store.setRemoteWorkspaceStorageMode(true);
  store.bindBrowserWorkspaceStorage('b'.repeat(64));
  expect(store.workspaceLocalStorage.getItem('draft')).toBeNull();
  expect(store.workspaceStorageKey('projects')).not.toBe(firstDb);
  store.workspaceLocalStorage.setItem('draft', 'second account');
  vi.resetModules();
  store = await load();
  store.setRemoteWorkspaceStorageMode(true);
  store.bindBrowserWorkspaceStorage('a'.repeat(64));
  expect(store.workspaceLocalStorage.getItem('draft')).toBe('retained draft');
});
