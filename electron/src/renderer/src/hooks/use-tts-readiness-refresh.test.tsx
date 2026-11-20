import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useTtsReadiness } from './use-tts-readiness';

const remote = vi.hoisted(() => ({ ready: false, reads: 0 }));

vi.mock('./use-backend-status', () => ({
  useBackendStatus: () => ({ stage: 'ready' }),
}));

vi.mock('@/lib/nimi-client', () => ({
  getNimiClient: () => ({
    aiConfig: {
      get: vi.fn(async () => {
        remote.reads += 1;
        return {
          effectiveSelections: remote.ready
            ? [{ capabilityContract: 'audio.synthesize', state: 'ready' }]
            : [],
        };
      }),
    },
  }),
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  remote.ready = false;
  remote.reads = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

it('clears the "not ready" gate once Nimi AI capability selection becomes ready', async () => {
  const { result } = renderHook(() => useTtsReadiness(), { wrapper });
  await act(() => vi.advanceTimersByTimeAsync(10));
  expect(result.current).toBe('engine');

  remote.ready = true;
  await act(() => vi.advanceTimersByTimeAsync(15_010));

  expect(result.current).toBeNull();
});
