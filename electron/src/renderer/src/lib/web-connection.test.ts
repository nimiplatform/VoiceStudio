import { afterEach, expect, it, vi } from 'vitest';

const mockShell = vi.hoisted(() => ({ scope: null as unknown }));

vi.mock('@nimiplatform/app-shell', () => ({
  getNimiShell: () => ({ scope: mockShell.scope }),
}));

afterEach(() => {
  mockShell.scope = null;
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('treats desktop carrier as connected without waiting on a remote tunnel scope', async () => {
  vi.stubGlobal('__NIMI_CARRIER__', 'desktop');
  const connection = await import('./web-connection');
  expect(connection.isWebWorkspace).toBe(false);
  expect(connection.isAndroidWorkspace()).toBe(false);
  expect(connection.workspaceConnected()).toBe(true);
});

it('tracks remote shell scope state and notifies subscribers on shell scope/state events', async () => {
  vi.stubGlobal('__NIMI_CARRIER__', 'mobile');
  const connection = await import('./web-connection');
  expect(connection.isWebWorkspace).toBe(true);
  expect(connection.isAndroidWorkspace()).toBe(true);
  expect(connection.workspaceConnected()).toBe(false);

  const listener = vi.fn();
  const unsubscribe = connection.subscribeWorkspaceConnection(listener);

  mockShell.scope = { client: {} };
  window.dispatchEvent(new CustomEvent('nimi:scope-change'));
  expect(listener).toHaveBeenCalledTimes(1);
  expect(connection.workspaceConnected()).toBe(true);

  mockShell.scope = null;
  window.dispatchEvent(new CustomEvent('nimi:state-change'));
  expect(listener).toHaveBeenCalledTimes(2);
  expect(connection.workspaceConnected()).toBe(false);

  unsubscribe();
  window.dispatchEvent(new CustomEvent('nimi:scope-change'));
  expect(listener).toHaveBeenCalledTimes(2);
});
