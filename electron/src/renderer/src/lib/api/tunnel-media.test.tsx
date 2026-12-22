import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type FakeShell = {
  snapshot: { identity: { status: string; viewKey?: string }; runtime: { status: string; reason?: string }; revoked: boolean; view: { viewKey: string; scope: object | null } | null };
  addEventListener: (name: string, fn: EventListener) => void;
  removeEventListener: (name: string, fn: EventListener) => void;
  emit: (name: string) => void;
};

let fakeShell: FakeShell | null = null;

vi.mock('@nimiplatform/app-shell', () => ({
  getNimiShell: () => fakeShell,
}));

import { useTunnelMediaUrl } from './tunnel-media';

function createFakeShell(status: string): FakeShell {
  const listeners = new Map<string, Set<EventListener>>();
  return {
    snapshot: { identity: { status: 'signed-in', viewKey: 'identity-1' }, runtime: { status }, revoked: false, view: { viewKey: 'web-1', scope: status === 'connected' ? {} : null } },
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

function Probe({ url, onError }: { url?: string | null; onError?: (error: Error) => void }) {
  const resolved = useTunnelMediaUrl(url, onError ? { onError } : undefined);
  return <div data-testid="resolved">{resolved ?? ''}</div>;
}

describe('useTunnelMediaUrl', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    vi.stubGlobal('__NIMI_CARRIER__', 'desktop');
    fakeShell = createFakeShell('connected');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('returns /api/* URLs untouched on desktop without calling fetch', () => {
    const fetchSpy = vi.spyOn(window, 'fetch');
    const view = render(<Probe url="/api/audio/sample.wav" />);
    expect(view.getByTestId('resolved').textContent).toBe('/api/audio/sample.wav');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('passes through blob:, data:, and external URLs untouched on web carrier', () => {
    vi.stubGlobal('__NIMI_CARRIER__', 'web');
    const fetchSpy = vi.spyOn(window, 'fetch');
    for (const url of ['blob:https://example.test/1', 'data:image/png;base64,AA==', 'https://cdn.example.test/a.png']) {
      const view = render(<Probe url={url} />);
      expect(view.getByTestId('resolved').textContent).toBe(url);
      view.unmount();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('does not request private media when the initial snapshot is already revoked', () => {
    vi.stubGlobal('__NIMI_CARRIER__', 'web');
    fakeShell = createFakeShell('unavailable');
    fakeShell.snapshot.revoked = true;
    fakeShell.snapshot.view = null;
    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValue(new Response(''));
    const view = render(<Probe url="/api/audio/private.wav" />);
    expect(fetchSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('does not carry a detached media request forward to a later admission', () => {
    vi.stubGlobal('__NIMI_CARRIER__', 'web');
    const shell = createFakeShell('disconnected');
    fakeShell = shell;
    shell.snapshot.view = null;
    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValue(new Response(''));
    const view = render(<Probe url="/api/audio/previous-workspace.wav" />);
    shell.snapshot.runtime.status = 'connected';
    shell.snapshot.view = { viewKey: 'another-workspace', scope: {} };
    act(() => shell.emit('nimi:state-change'));
    expect(fetchSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('fetches /api/* media via window.fetch on web carrier and revokes blob URL on unmount and nimi:revoked', async () => {
    vi.stubGlobal('__NIMI_CARRIER__', 'web');
    const createSpy = vi.fn(() => 'blob:voicestudio/tunnel-1');
    const revokeSpy = vi.fn();
    URL.createObjectURL = createSpy;
    URL.revokeObjectURL = revokeSpy;
    const fetchSpy = vi
      .spyOn(window, 'fetch')
      .mockResolvedValue(new Response(new Blob(['audio-bytes'], { type: 'audio/wav' }), { status: 200 }));

    const view = render(<Probe url="/api/audio/take.wav" />);
    await waitFor(() => {
      expect(view.getByTestId('resolved').textContent).toBe('blob:voicestudio/tunnel-1');
    });
    expect(fetchSpy).toHaveBeenCalledWith('/api/audio/take.wav', expect.objectContaining({ signal: expect.any(AbortSignal) }));

    act(() => {
      window.dispatchEvent(new CustomEvent('nimi:revoked'));
    });
    expect(revokeSpy).toHaveBeenCalledWith('blob:voicestudio/tunnel-1');
    expect(view.getByTestId('resolved').textContent).toBe('');

    view.unmount();
  });

  it('retries automatically on reconnect after transient 503 without refetching once loaded', async () => {
    vi.stubGlobal('__NIMI_CARRIER__', 'web');
    const shell = createFakeShell('connected');
    fakeShell = shell;
    URL.createObjectURL = vi.fn(() => 'blob:voicestudio/tunnel-recovered');
    URL.revokeObjectURL = vi.fn();
    const fetchSpy = vi
      .spyOn(window, 'fetch')
      .mockResolvedValueOnce(new Response('Service Unavailable', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(new Blob(['audio-bytes'], { type: 'audio/wav' }), { status: 200 }),
      );

    const onError = vi.fn();
    const view = render(<Probe url="/api/audio/transient.wav" onError={onError} />);
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
    expect(view.getByTestId('resolved').textContent).toBe('');
    await waitFor(() => {
      expect(onError).toHaveBeenCalledTimes(1);
    });
    expect(onError.mock.calls[0]?.[0]).toBeInstanceOf(Error);
    expect(onError.mock.calls[0]?.[0]?.message).toContain('503');

    shell.snapshot.runtime.status = 'recovering';
    shell.snapshot.view = { viewKey: 'web-1', scope: null };
    // Reconnect event while still recovering must not retry prematurely.
    act(() => {
      window.dispatchEvent(new CustomEvent('nimi:state-change'));
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Once runtime reconnects, hook retries automatically and resolves blob URL.
    shell.snapshot.runtime.status = 'connected';
    shell.snapshot.view = { viewKey: 'web-1', scope: {} };
    act(() => {
      window.dispatchEvent(new CustomEvent('nimi:state-change'));
    });
    await waitFor(() => {
      expect(view.getByTestId('resolved').textContent).toBe('blob:voicestudio/tunnel-recovered');
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);

    // Subsequent state changes while already loaded must NOT trigger a 3rd fetch.
    act(() => {
      window.dispatchEvent(new CustomEvent('nimi:state-change'));
      shell.emit('nimi:scope-change');
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    view.unmount();
  });

  it('invokes onError on 404 tunnel fetch failure so players can stop loading or switch to fallbackSrc', async () => {
    vi.stubGlobal('__NIMI_CARRIER__', 'web');
    const onError = vi.fn();
    vi.spyOn(window, 'fetch').mockResolvedValueOnce(new Response('Not Found', { status: 404 }));

    const view = render(<Probe url="/api/audio/missing.wav" onError={onError} />);
    await waitFor(() => {
      expect(onError).toHaveBeenCalledTimes(1);
    });
    expect(onError.mock.calls[0]?.[0]?.message).toContain('404');
    expect(view.getByTestId('resolved').textContent).toBe('');

    view.unmount();
  });

  it('revokes active blob URL on explicit manual-disconnect or signed-out state-change', async () => {
    vi.stubGlobal('__NIMI_CARRIER__', 'web');
    const shell = createFakeShell('connected');
    fakeShell = shell;
    URL.createObjectURL = vi.fn(() => 'blob:voicestudio/tunnel-disconnect');
    const revokeSpy = vi.fn();
    URL.revokeObjectURL = revokeSpy;
    vi.spyOn(window, 'fetch').mockResolvedValueOnce(
      new Response(new Blob(['audio-bytes'], { type: 'audio/wav' }), { status: 200 }),
    );

    const view = render(<Probe url="/api/audio/clip.wav" />);
    await waitFor(() => {
      expect(view.getByTestId('resolved').textContent).toBe('blob:voicestudio/tunnel-disconnect');
    });

    shell.snapshot.identity = { status: 'signed-out' };
    shell.snapshot.view = null;
    shell.snapshot.runtime = { status: 'disconnected', reason: 'signed-out' };
    act(() => {
      window.dispatchEvent(new CustomEvent('nimi:state-change'));
    });

    expect(revokeSpy).toHaveBeenCalledWith('blob:voicestudio/tunnel-disconnect');
    expect(view.getByTestId('resolved').textContent).toBe('');

    view.unmount();
  });
});
