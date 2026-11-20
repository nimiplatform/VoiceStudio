import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useDubLivePreview } from './use-dub-live-preview';
import { claimPlayback, stopActivePlayback } from '@/lib/audio/playback';
import { acquireSynthesis } from '@/lib/synthesis-lock';
import { appActivity } from '@/lib/app-activity';

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock('@/lib/api/client', () => ({ apiFetch: mocks.apiFetch }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

class MockAudio {
  static instances: MockAudio[] = [];
  listeners = new Map<string, () => void>();
  pause = vi.fn();
  play = vi.fn(async () => {});
  constructor(readonly src: string) {
    MockAudio.instances.push(this);
  }
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, listener);
  }
  emit(type: string) {
    this.listeners.get(type)?.();
  }
}

const segment = {
  id: 'line',
  start: 0,
  end: 1,
  text: 'Hello',
  text_original: 'Hello',
  profile_id: 'voice',
};
let extraRelease: (() => void) | null = null;
let revokeObjectURL: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal('Audio', MockAudio);
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:dub-preview');
  revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  MockAudio.instances = [];
  mocks.apiFetch
    .mockReset()
    .mockImplementation(async () => new Response(new Uint8Array([1, 2, 3, 4])));
});

afterEach(() => {
  cleanup();
  stopActivePlayback();
  extraRelease?.();
  extraRelease = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function startPreview() {
  const view = renderHook(
    ({ enabled }) => useDubLivePreview({ enabled, language: 'English', jobId: 'job-1' }),
    { initialProps: { enabled: true } },
  );
  await act(async () => {
    view.result.current.onToggle(segment);
  });
  await vi.waitFor(() => expect(MockAudio.instances).toHaveLength(1));
  expect(appActivity.state.synthesis).toBe(1);
  return { ...view, audio: MockAudio.instances[0]! };
}

function expectReleased() {
  expect(appActivity.state.synthesis).toBe(0);
  extraRelease = acquireSynthesis();
  expect(extraRelease).toBeTypeOf('function');
  extraRelease?.();
  extraRelease = null;
}

it.each(['stop', 'replacement'] as const)(
  'releases an unfinished live preview after global playback %s',
  async (mode) => {
    const { result, audio } = await startPreview();
    act(() => {
      if (mode === 'stop') stopActivePlayback();
      else extraRelease = claimPlayback(vi.fn(), 'reference');
    });
    expect(audio.pause).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:dub-preview');
    expect(result.current.liveSegmentId).toBeNull();
    extraRelease?.();
    extraRelease = null;
    expectReleased();
    await act(async () => {
      result.current.onToggle(segment);
    });
    await vi.waitFor(() => expect(MockAudio.instances).toHaveLength(2));
  },
);

it('keeps the live preview active until playback naturally ends', async () => {
  const { result, audio } = await startPreview();
  expect(result.current.liveSegmentId).toBe(segment.id);
  act(() => {
    audio.emit('ended');
  });
  expect(result.current.liveSegmentId).toBeNull();
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:dub-preview');
  expectReleased();
});

it.each(['disable', 'unmount'] as const)('releases a live preview on %s', async (mode) => {
  const { rerender, unmount, audio } = await startPreview();
  if (mode === 'disable') rerender({ enabled: false });
  else unmount();
  expect(audio.pause).toHaveBeenCalledOnce();
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:dub-preview');
  expectReleased();
});
