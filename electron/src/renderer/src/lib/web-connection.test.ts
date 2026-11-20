import { expect, it, vi } from 'vitest';
it('cannot rebind an old document and rejects both waiting and later work after scope loss', async () => {
  vi.resetModules();
  const connection = await import('./web-connection');
  const port = {
    onmessage: null as null | ((event: { data: unknown }) => void),
    start: vi.fn(),
    close: vi.fn(),
    postMessage: vi.fn(),
  };
  connection.bindWebWorkspace(port as unknown as MessagePort);
  const pending = connection.webBusinessCall('workspace.write', { id: 'original' });
  const observed = expect(pending).rejects.toThrow('ended');
  expect(() => connection.bindWebWorkspace({} as MessagePort)).toThrow('already bound');
  port.onmessage!({ data: { ended: true } });
  await observed;
  await expect(connection.webBusinessCall('workspace.write', { id: 'later' })).rejects.toThrow(
    'unavailable',
  );
  expect(port.postMessage).toHaveBeenCalledTimes(1);
});
