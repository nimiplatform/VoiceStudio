// @vitest-environment node
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  isPackaged: false,
  spawnMock: vi.fn(),
  existsSyncMock: vi.fn((_target?: unknown) => true),
}));

vi.mock('electron', () => ({
  app: {
    get isPackaged() {
      return state.isPackaged;
    },
  },
}));

vi.mock('node:child_process', () => ({
  spawn: (...args: unknown[]) => state.spawnMock(...args),
}));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return {
    ...actual,
    existsSync: (target: unknown) => state.existsSyncMock(target),
  };
});

function createFakeChild() {
  const child = new EventEmitter() as EventEmitter & {
    stdin: PassThrough;
    stdout: PassThrough;
    stderr: PassThrough;
    exitCode: number | null;
    kill: ReturnType<typeof vi.fn>;
  };
  child.stdin = new PassThrough();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.exitCode = null;
  child.kill = vi.fn(() => {
    child.exitCode = 0;
    child.emit('exit', 0);
  });
  return child;
}

describe('BackendSupervisor launch guardrails', () => {
  const originalResourcesPath = process.resourcesPath;

  beforeEach(() => {
    state.isPackaged = false;
    state.spawnMock.mockReset();
    state.existsSyncMock.mockReset();
    state.existsSyncMock.mockReturnValue(true);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ service: 'voicestudio-business' }), { status: 200 })),
    );
  });

  afterEach(() => {
    Object.defineProperty(process, 'resourcesPath', {
      value: originalResourcesPath,
      configurable: true,
    });
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('spawns unpackaged Python with -I -B -X utf8 and PYTHONDONTWRITEBYTECODE=1', async () => {
    vi.stubEnv('OMNIVOICE_PORT', '4123');
    vi.stubEnv('OMNIVOICE_DATA_DIR', 'C:\\dev-data');
    vi.stubEnv('PYTHONPATH', 'C:\\evil-pythonpath');
    vi.stubEnv('PYTHONHOME', 'C:\\evil-pythonhome');
    const child = createFakeChild();
    state.spawnMock.mockReturnValue(child);

    const { BackendSupervisor } = await import('./business-backend');
    const supervisor = new BackendSupervisor({ run: vi.fn() });
    await supervisor.start();

    expect(supervisor.port).toBe(4123);
    expect(state.spawnMock).toHaveBeenCalledTimes(1);
    const [executable, args, options] = state.spawnMock.mock.calls[0] as [
      string,
      string[],
      { env: Record<string, string | undefined> },
    ];
    expect(executable).toMatch(/python\.exe$/);
    expect(args.slice(0, 4)).toEqual(['-I', '-B', '-X', 'utf8']);
    expect(args[4]).toMatch(/nimi_main\.py$/);
    expect(options.env.PYTHONDONTWRITEBYTECODE).toBe('1');
    expect(options.env.PYTHONUTF8).toBe('1');
    expect(options.env.OMNIVOICE_DATA_DIR).toBe('C:\\dev-data');
    expect(options.env.PYTHONPATH).toBeUndefined();
    expect(options.env.PYTHONHOME).toBeUndefined();

    await supervisor.shutdown();
  });

  it('ignores external OMNIVOICE_PORT, OMNIVOICE_DATA_DIR, and PYTHON* overrides when packaged', async () => {
    state.isPackaged = true;
    Object.defineProperty(process, 'resourcesPath', {
      value: 'C:\\Program Files\\VoiceStudio\\resources',
      configurable: true,
    });
    vi.stubEnv('OMNIVOICE_PORT', '4999');
    vi.stubEnv('OMNIVOICE_DATA_DIR', 'C:\\attacker-data');
    vi.stubEnv('OMNIVOICE_DIAGNOSTICS_DIR', 'C:\\app-diagnostics');
    vi.stubEnv('PYTHONPATH', 'C:\\evil-pythonpath');
    vi.stubEnv('PYTHONHOME', 'C:\\evil-pythonhome');
    const child = createFakeChild();
    state.spawnMock.mockReturnValue(child);

    const { BackendSupervisor } = await import('./business-backend');
    const supervisor = new BackendSupervisor({ run: vi.fn() });
    await supervisor.start();

    expect(supervisor.port).toBe(3900);
    expect(state.spawnMock).toHaveBeenCalledTimes(1);
    const [executable, args, options] = state.spawnMock.mock.calls[0] as [
      string,
      string[],
      { env: Record<string, string | undefined> },
    ];
    expect(executable).toMatch(/business[\\/]voicestudio-business\.exe$/);
    expect(args).toEqual([]);
    expect(options.env.OMNIVOICE_PORT).toBe('3900');
    expect(options.env.OMNIVOICE_DATA_DIR).toBeUndefined();
    expect(options.env.OMNIVOICE_DIAGNOSTICS_DIR).toBe('C:\\app-diagnostics');
    expect(options.env.PYTHONPATH).toBeUndefined();
    expect(options.env.PYTHONHOME).toBeUndefined();
    expect(options.env.PYTHONDONTWRITEBYTECODE).toBe('1');

    await supervisor.shutdown();
  });
});
