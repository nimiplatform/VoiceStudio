import { describe, it, expect, vi } from 'vitest';
import { IdentityFiles } from './identity-files';

const intent = { key: '#/transcriptions:audio', route: '#/transcriptions', accept: 'audio/*', multiple: false };
const source = () => new File(['real selected bytes'], 'sample.wav', { type: 'audio/wav' });

describe('identity file ownership', () => {
  it('retains selection through picker disconnect and delivers only to a ready new document on the original PC', () => {
    const identity = new AbortController(), old = new AbortController(), current = new AbortController();
    const opened = vi.fn(), oldSend = vi.fn(), newSend = vi.fn();
    const files = new IdentityFiles(identity.signal, opened);
    files.bind({ target: 'pc-a', view: 'old', signal: old.signal, send: oldSend });
    files.choose(intent, 'old'); old.abort(); files.selected([source()]);
    expect(files.canDeliver()).toBe(false);
    files.bind({ target: 'pc-a', view: 'new', signal: current.signal, send: newSend });
    files.input(intent.key, true, 'old'); expect(files.canDeliver()).toBe(false);
    files.input(intent.key, true, 'new'); expect(files.canDeliver()).toBe(true);
    files.deliver(); expect(oldSend).not.toHaveBeenCalled(); expect(newSend).toHaveBeenCalledOnce();
    const sent = newSend.mock.calls[0][0]; expect(sent.files[0].name).toBe('sample.wav');
    files.accepted(sent.id, 'old'); expect(files.getSelection()).toBeDefined();
    files.accepted(sent.id, 'new'); expect(files.getSelection()).toBeUndefined();
  });
  it('does not send to another PC and clears choices and drafts when identity ends', () => {
    const identity = new AbortController(), scope = new AbortController();
    const files = new IdentityFiles(identity.signal, vi.fn());
    files.bind({ target: 'pc-a', view: 'a', signal: scope.signal, send: vi.fn() });
    files.draft('batch/languages', ['Spanish'], 'a'); files.choose(intent, 'a'); files.selected([source()]);
    files.bind({ target: 'pc-b', view: 'b', signal: scope.signal, send: vi.fn() }); files.input(intent.key, true, 'b');
    expect(files.canDeliver()).toBe(false); expect(files.snapshot('pc-b')).toEqual({});
    identity.abort(); expect(files.getSelection()).toBeUndefined(); expect(files.snapshot('pc-a')).toEqual({});
  });
  it('does not replay an unconfirmed delivery after disconnection', () => {
    vi.useFakeTimers();
    const identity = new AbortController(), scope = new AbortController(), next = new AbortController();
    const send = vi.fn(), files = new IdentityFiles(identity.signal, vi.fn());
    files.bind({ target: 'pc-a', view: 'a', signal: scope.signal, send });
    files.choose(intent, 'a'); files.selected([source()]); files.input(intent.key, true, 'a'); files.deliver();
    scope.abort(); files.bind({ target: 'pc-a', view: 'b', signal: next.signal, send }); files.input(intent.key, true, 'b');
    vi.advanceTimersByTime(10001);
    expect(files.getSelection()?.state).toBe('unconfirmed'); expect(files.canDeliver()).toBe(false); expect(send).toHaveBeenCalledOnce();
    identity.abort(); vi.useRealTimers();
  });
});
