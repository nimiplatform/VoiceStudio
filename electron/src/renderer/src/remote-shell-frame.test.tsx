import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const appMountSpy = vi.fn();
const waitForNimiShellMock = vi.fn();

vi.mock('@fontsource-variable/inter', () => ({}));
vi.mock('./styles/globals.css', () => ({}));
vi.mock('./styles/web.css', () => ({}));
vi.mock('./i18n', () => ({}));
vi.mock('./hooks/use-appearance', () => ({}));
vi.mock('./lib/preload-recovery', () => ({ installPreloadRecovery: vi.fn() }));
vi.mock('./lib/global-error-recovery', () => ({ installGlobalErrorRecovery: vi.fn() }));
vi.mock('./lib/foreign-dom-guard', () => ({ installForeignDomGuard: vi.fn() }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));
vi.mock('@nimiplatform/app-shell', () => ({
  waitForNimiShell: (...args: unknown[]) => waitForNimiShellMock(...args),
}));
vi.mock('./app', () => ({
  App: function MockApp() {
    appMountSpy();
    return <div data-testid="private-app">mounted</div>;
  },
}));



type FakeShell = {
  scope: { viewKey: string } | null;
  snapshot: {
    identity:
      | { status: 'signed-out' }
      | { status: 'signed-in'; viewKey: string; user: { accountId: string } | null };
    runtime: { status: string };
    pendingRevocation: boolean;
    issue: { area: 'identity' | 'runtime'; message: string; reasonCode: string } | null;
    webView: { viewKey: string } | null;
  };
  addEventListener: (name: string, fn: EventListener) => void;
  removeEventListener: (name: string, fn: EventListener) => void;
  emit: (name: string) => void;
};

function createFakeShell(): FakeShell {
  const listeners = new Map<string, Set<EventListener>>();
  return {
    scope: { viewKey: 'mobile-view-1' },
    snapshot: {
      identity: { status: 'signed-in', viewKey: 'mobile-view-1', user: { accountId: 'acct-1' } },
      runtime: { status: 'connected' },
      pendingRevocation: false,
      issue: null,
      webView: null,
    },
    addEventListener(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(fn);
    },
    removeEventListener(name, fn) {
      listeners.get(name)?.delete(fn);
    },
    emit(name) {
      for (const fn of listeners.get(name) ?? []) {
        fn(new Event(name));
      }
    },
  };
}

describe('RemoteShellFrame mobile paused/revoked guard', () => {
  beforeEach(() => {
    appMountSpy.mockReset();
    waitForNimiShellMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retains the web editor during a connection change and clears it on lost admission', async () => {
    vi.resetModules();
    const { RemoteShellFrame } = await import('./remote-shell-frame');
    const shell = createFakeShell();
    shell.snapshot.webView = { viewKey: 'approved' };
    waitForNimiShellMock.mockResolvedValue(shell);
    const view = render(<RemoteShellFrame carrier="web" />);
    const editor = await view.findByTestId('private-app');
    shell.scope = null;
    await act(async () => shell.emit('nimi:scope-change'));
    expect(view.getByTestId('private-app')).toBe(editor);
    shell.scope = { viewKey: 'new-connection' };
    await act(async () => shell.emit('nimi:scope-change'));
    expect(view.getByTestId('private-app')).toBe(editor);
    shell.snapshot.webView = null;
    shell.scope = null;
    await act(async () => shell.emit('nimi:state-change'));
    expect(view.queryByTestId('private-app')).toBeNull();
    view.unmount();
  });

  it('unmounts mobile AppComponent on pause/revocation and never re-mounts on subsequent state changes', async () => {
    vi.resetModules();
    const { RemoteShellFrame } = await import('./remote-shell-frame');
    const shell = createFakeShell();
    waitForNimiShellMock.mockResolvedValue(shell);

    const view = render(<RemoteShellFrame carrier="mobile" />);
    await waitFor(() => {
      expect(view.queryByTestId('private-app')).not.toBeNull();
    });
    const mountsBeforePause = appMountSpy.mock.calls.length;

    // Source paused on PC: runtime drops scope, issue reports RUNTIME_CLIENT_SOURCE_PAUSED.
    shell.scope = null;
    shell.snapshot.runtime = { status: 'unavailable' };
    shell.snapshot.issue = {
      area: 'runtime',
      message: 'Connection paused on your PC',
      reasonCode: 'RUNTIME_CLIENT_SOURCE_PAUSED',
    };
    await act(async () => {
      shell.emit('nimi:revoked');
      shell.emit('nimi:state-change');
      await Promise.resolve();
    });

    expect(view.queryByTestId('private-app')).toBeNull();

    // Subsequent state-change events while paused or pendingRevocation must NEVER re-mount AppComponent.
    await act(async () => {
      shell.emit('nimi:state-change');
      shell.emit('nimi:scope-change');
      await Promise.resolve();
    });
    expect(view.queryByTestId('private-app')).toBeNull();

    shell.snapshot.issue = null;
    shell.snapshot.pendingRevocation = true;
    await act(async () => {
      shell.emit('nimi:state-change');
      await Promise.resolve();
    });
    expect(view.queryByTestId('private-app')).toBeNull();
    expect(appMountSpy.mock.calls.length).toBe(mountsBeforePause);

    view.unmount();
  });
});
