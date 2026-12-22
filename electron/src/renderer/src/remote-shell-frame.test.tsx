import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const appMountSpy = vi.fn();
const waitForNimiShellMock = vi.fn();
const stopActivePlaybackMock = vi.fn();
const closeDockMock = vi.fn();
const clearLatestOutputMock = vi.fn();
const cancelQueriesMock = vi.fn().mockResolvedValue(undefined);
const clearQueryClientMock = vi.fn();

vi.mock('@fontsource-variable/inter', () => ({}));
vi.mock('./styles/globals.css', () => ({}));
vi.mock('./styles/web.css', () => ({}));
vi.mock('./i18n', () => ({}));
vi.mock('./hooks/use-appearance', () => ({}));
vi.mock('./lib/preload-recovery', () => ({ installPreloadRecovery: vi.fn() }));
vi.mock('./lib/global-error-recovery', () => ({ installGlobalErrorRecovery: vi.fn() }));
vi.mock('./lib/foreign-dom-guard', () => ({ installForeignDomGuard: vi.fn() }));
vi.mock('./lib/audio/playback', () => ({
  stopActivePlayback: (...args: unknown[]) => stopActivePlaybackMock(...args),
}));
vi.mock('./lib/store/now-playing', () => ({
  closeDock: (...args: unknown[]) => closeDockMock(...args),
}));
vi.mock('./lib/store/output', () => ({
  clearLatestOutput: (...args: unknown[]) => clearLatestOutputMock(...args),
}));
vi.mock('./lib/query', () => ({
  queryClient: {
    cancelQueries: (...args: unknown[]) => cancelQueriesMock(...args),
    clear: (...args: unknown[]) => clearQueryClientMock(...args),
  },
}));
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
    runtime: { status: string; reason?: 'manual-disconnect' | 'signed-out' };
    pendingRevocation: boolean;
    issue: { area: 'identity' | 'runtime'; message: string; reasonCode: string } | null;
    revoked: boolean;
    view: { viewKey: string; scope: { viewKey: string } | null } | null;
  };
  addEventListener: (name: string, fn: EventListener) => void;
  removeEventListener: (name: string, fn: EventListener) => void;
  emit: (name: string, detail?: unknown) => void;
};

function createFakeShell(): FakeShell {
  const listeners = new Map<string, Set<EventListener>>();
  return {
    scope: { viewKey: 'connection-1' },
    snapshot: {
      identity: { status: 'signed-in', viewKey: 'identity-1', user: { accountId: 'acct-1' } },
      runtime: { status: 'connected' },
      pendingRevocation: false,
      issue: null,
      revoked: false,
      view: { viewKey: 'connection-1', scope: { viewKey: 'connection-1' } },
    },
    addEventListener(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(fn);
    },
    removeEventListener(name, fn) {
      listeners.get(name)?.delete(fn);
    },
    emit(name, detail) {
      const event = detail === undefined ? new Event(name) : new CustomEvent(name, { detail });
      for (const fn of listeners.get(name) ?? []) {
        fn(event);
      }
    },
  };
}

describe('RemoteShellFrame mobile paused/revoked guard', () => {
  beforeEach(() => {
    appMountSpy.mockReset();
    waitForNimiShellMock.mockReset();
    stopActivePlaybackMock.mockReset();
    closeDockMock.mockReset();
    clearLatestOutputMock.mockReset();
    cancelQueriesMock.mockClear();
    clearQueryClientMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not mount a revoked editor on startup or open a retained view without a first connection', async () => {
    vi.resetModules();
    const { RemoteShellFrame } = await import('./remote-shell-frame');
    const shell = createFakeShell();
    shell.snapshot.revoked = true;
    shell.snapshot.view = null;
    waitForNimiShellMock.mockResolvedValue(shell);
    const view = render(<RemoteShellFrame carrier="mobile" />);
    await act(async () => { await Promise.resolve(); });
    expect(appMountSpy).not.toHaveBeenCalled();
    shell.snapshot.revoked = false;
    shell.snapshot.view = null;
    shell.scope = null;
    await act(async () => shell.emit('nimi:state-change'));
    expect(view.queryByTestId('private-app')).toBeNull();
    shell.scope = { viewKey: 'connection-2' };
    shell.snapshot.view = { viewKey: 'connection-2', scope: shell.scope };
    await act(async () => shell.emit('nimi:state-change'));
    await view.findByTestId('private-app');
    view.unmount();
  });

  it('retains the web editor during a connection change and clears it on lost admission', async () => {
    vi.resetModules();
    const { RemoteShellFrame } = await import('./remote-shell-frame');
    const shell = createFakeShell();
    shell.snapshot.view = { viewKey: 'web-1-1', scope: shell.scope };
    waitForNimiShellMock.mockResolvedValue(shell);
    const view = render(<RemoteShellFrame carrier="web" />);
    const editor = await view.findByTestId('private-app');

    // Transient disconnect keeps mounted editor intact.
    shell.scope = null;
    shell.snapshot.view = { viewKey: 'web-1-1', scope: null };
    shell.snapshot.runtime = { status: 'recovering' };
    await act(async () => {
      shell.emit('nimi:scope-change', {
        scope: null,
        viewKey: 'web-1-1',
        retained: true,
        reason: 'transient-disconnect',
      });
      shell.emit('nimi:state-change');
    });
    expect(view.getByTestId('private-app')).toBe(editor);

    // Reconnect under new connection-* viewKey keeps the same web-1-1 view intact.
    shell.scope = { viewKey: 'connection-2' };
    shell.snapshot.view = { viewKey: 'web-1-1', scope: shell.scope };
    shell.snapshot.runtime = { status: 'connected' };
    await act(async () => {
      shell.emit('nimi:scope-change', {
        scope: shell.scope,
        viewKey: 'web-1-1',
        retained: true,
        reason: 'connected',
      });
      shell.emit('nimi:state-change');
    });
    expect(view.getByTestId('private-app')).toBe(editor);

    // A new Web admission must not reuse local component state, even if
    // the account stays signed in and both snapshots arrive in the same tick.
    shell.scope = { viewKey: 'connection-3' };
    shell.snapshot.view = { viewKey: 'web-1-3', scope: shell.scope };
    await act(async () => shell.emit('nimi:state-change'));
    expect(await view.findByTestId('private-app')).not.toBe(editor);

    // Lost admission unmounts editor and disposes playback + private caches.
    shell.scope = null;
    shell.snapshot.view = null;
    shell.snapshot.runtime = { status: 'disconnected' };
    await act(async () => shell.emit('nimi:state-change'));
    expect(view.queryByTestId('private-app')).toBeNull();
    expect(stopActivePlaybackMock).toHaveBeenCalled();
    expect(closeDockMock).toHaveBeenCalled();
    expect(clearLatestOutputMock).toHaveBeenCalled();
    expect(clearQueryClientMock).toHaveBeenCalled();
    view.unmount();
  });

  it('unmounts mobile AppComponent on pause/revocation and clears latch only on explicit state-change signed-out after pendingRevocation clears', async () => {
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
    shell.snapshot.view = null;
    shell.snapshot.runtime = { status: 'unavailable' };
    shell.snapshot.revoked = true;
    shell.snapshot.issue = {
      area: 'runtime',
      message: 'Connection paused on your PC',
      reasonCode: 'RUNTIME_CLIENT_SOURCE_PAUSED',
    };
    await act(async () => {
      shell.emit('nimi:revoked', { reasonCode: 'RUNTIME_CLIENT_SOURCE_PAUSED' });
      shell.emit('nimi:state-change');
      await Promise.resolve();
    });
    expect(view.queryByTestId('private-app')).toBeNull();

    // Subsequent state-change events while paused must NEVER re-mount AppComponent.
    await act(async () => {
      shell.emit('nimi:state-change');
      shell.emit('nimi:scope-change');
      await Promise.resolve();
    });
    expect(view.queryByTestId('private-app')).toBeNull();

    // Failed sign-out with pendingRevocation: true MUST keep revocation latched (checked FIRST).
    shell.snapshot.identity = { status: 'signed-out' };
    shell.snapshot.runtime = { status: 'disconnected', reason: 'signed-out' };
    shell.snapshot.issue = null;
    shell.snapshot.pendingRevocation = true;
    await act(async () => {
      shell.emit('nimi:state-change');
      await Promise.resolve();
    });
    expect(view.queryByTestId('private-app')).toBeNull();
    expect(appMountSpy.mock.calls.length).toBe(mountsBeforePause);

    // Explicit signed-out via nimi:state-change ONLY once pendingRevocation clears releases latch and wipes state.
    clearQueryClientMock.mockClear();
    shell.snapshot.revoked = false;
    shell.snapshot.pendingRevocation = false;
    await act(async () => {
      shell.emit('nimi:state-change');
      await Promise.resolve();
    });
    expect(view.queryByTestId('private-app')).toBeNull();
    expect(clearQueryClientMock).toHaveBeenCalled();

    // Fresh sign-in and connection after explicit sign-out can mount cleanly again.
    shell.snapshot.identity = {
      status: 'signed-in',
      viewKey: 'identity-2',
      user: { accountId: 'acct-1' },
    };
    shell.snapshot.runtime = { status: 'connected' };
    shell.scope = { viewKey: 'connection-2' };
    shell.snapshot.view = { viewKey: shell.scope.viewKey, scope: shell.scope };
    await act(async () => {
      shell.emit('nimi:scope-change', {
        scope: shell.scope,
        viewKey: 'connection-2',
        retained: false,
        reason: 'connected',
      });
      shell.emit('nimi:state-change');
    });
    await waitFor(() => {
      expect(view.queryByTestId('private-app')).not.toBeNull();
    });

    view.unmount();
  });

  it('preserves mobile workspace on session-changed background suspend and retires immediately on manual-disconnect, signed-out, or snapshot.issue', async () => {
    vi.resetModules();
    const { RemoteShellFrame } = await import('./remote-shell-frame');
    const shell = createFakeShell();
    waitForNimiShellMock.mockResolvedValue(shell);

    const view = render(<RemoteShellFrame carrier="mobile" />);
    const editor = await view.findByTestId('private-app');

    // Mobile background suspend: session-changed with disconnected runtime, no reason, no issue.
    shell.scope = null;
    shell.snapshot.view = null;
    shell.snapshot.runtime = { status: 'disconnected' };
    await act(async () => {
      shell.emit('nimi:scope-change', {
        scope: null,
        viewKey: null,
        retained: false,
        reason: 'session-changed',
      });
      shell.emit('nimi:state-change');
    });
    expect(view.getByTestId('private-app')).toBe(editor);

    // Mobile foreground resume with new connection-2 keeps the exact same editor instance mounted.
    shell.scope = { viewKey: 'connection-2' };
    shell.snapshot.view = { viewKey: shell.scope.viewKey, scope: shell.scope };
    shell.snapshot.runtime = { status: 'connected' };
    await act(async () => {
      shell.emit('nimi:scope-change', {
        scope: shell.scope,
        viewKey: 'connection-2',
        retained: false,
        reason: 'connected',
      });
      shell.emit('nimi:state-change');
    });
    expect(view.getByTestId('private-app')).toBe(editor);

    // Manual disconnect immediately retires mobile workspace.
    shell.scope = null;
    shell.snapshot.view = null;
    shell.snapshot.runtime = { status: 'disconnected', reason: 'manual-disconnect' };
    await act(async () => {
      shell.emit('nimi:scope-change', {
        scope: null,
        viewKey: null,
        retained: false,
        reason: 'manual-disconnect',
      });
      shell.emit('nimi:state-change');
    });
    expect(view.queryByTestId('private-app')).toBeNull();

    // nimi:state-change-only explicit signed-out after manual-disconnect also clears private state cleanly.
    clearQueryClientMock.mockClear();
    shell.snapshot.identity = { status: 'signed-out' };
    shell.snapshot.runtime = { status: 'disconnected', reason: 'signed-out' };
    await act(async () => {
      shell.emit('nimi:state-change');
    });
    expect(view.queryByTestId('private-app')).toBeNull();
    expect(clearQueryClientMock).toHaveBeenCalled();

    // Reconnect then hit a non-revocation runtime snapshot.issue: mobile must immediately retire.
    shell.snapshot.identity = {
      status: 'signed-in',
      viewKey: 'identity-2',
      user: { accountId: 'acct-1' },
    };
    shell.snapshot.runtime = { status: 'connected' };
    shell.scope = { viewKey: 'connection-3' };
    shell.snapshot.view = { viewKey: shell.scope.viewKey, scope: shell.scope };
    await act(async () => {
      shell.emit('nimi:scope-change', {
        scope: shell.scope,
        viewKey: 'connection-3',
        retained: false,
        reason: 'connected',
      });
      shell.emit('nimi:state-change');
    });
    await waitFor(() => {
      expect(view.queryByTestId('private-app')).not.toBeNull();
    });

    shell.scope = null;
    shell.snapshot.view = null;
    shell.snapshot.runtime = { status: 'unavailable' };
    shell.snapshot.issue = {
      area: 'runtime',
      message: 'Could not reach PC',
      reasonCode: 'DIRECT_CONNECTION_UNAVAILABLE',
    };
    await act(async () => {
      shell.emit('nimi:state-change');
    });
    expect(view.queryByTestId('private-app')).toBeNull();

    view.unmount();
  });
});
