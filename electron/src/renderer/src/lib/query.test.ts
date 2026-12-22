import { QueryObserver } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { queryClient, queryKeys, subscribeNimiReadiness } from './query';

const shell = vi.hoisted(() => ({ snapshot: { revoked: false, view: { scope: {} as object | null } } }));
vi.mock('@nimiplatform/app-shell', () => ({ getNimiShell: () => shell }));

it('pauses interval polling while the window is hidden', () => {
  expect(queryClient.getDefaultOptions().queries?.refetchIntervalInBackground).toBe(false);
});

it('rechecks ready engines on a model change and discards the old connection’s late read', async () => {
  let finish!: (ready: boolean) => void;
  const old = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  const read = vi.fn().mockResolvedValueOnce(true).mockReturnValueOnce(old).mockResolvedValue(false);
  const observer = new QueryObserver(queryClient, {
    queryKey: queryKeys.engines,
    queryFn: read,
    staleTime: Infinity,
  });
  const stop = subscribeNimiReadiness();
  const unsubscribe = observer.subscribe(() => {});
  try {
    queryClient.setQueryData(['profiles'], ['draft']);
    await vi.waitFor(() => expect(observer.getCurrentResult().data).toBe(true));
    window.dispatchEvent(new Event('nimi:slot-change'));
    expect(read).toHaveBeenCalledTimes(2);
    expect(observer.getCurrentResult().data).toBeUndefined();
    shell.snapshot.view.scope = null;
    window.dispatchEvent(new Event('nimi:scope-change'));
    expect(read).toHaveBeenCalledTimes(2);
    shell.snapshot.revoked = true;
    window.dispatchEvent(new Event('nimi:revoked'));
    expect(read).toHaveBeenCalledTimes(2);
    shell.snapshot.revoked = false;
    shell.snapshot.view.scope = {};
    window.dispatchEvent(new Event('nimi:scope-change'));
    await vi.waitFor(() => expect(observer.getCurrentResult().data).toBe(false));
    finish(true);
    await old;
    expect(queryClient.getQueryData(queryKeys.engines)).toBe(false);
    expect(queryClient.getQueryData(['profiles'])).toEqual(['draft']);
    stop();
    window.dispatchEvent(new Event('nimi:slot-change'));
    expect(read).toHaveBeenCalledTimes(3);
  } finally {
    unsubscribe();
    stop();
    queryClient.clear();
  }
});
