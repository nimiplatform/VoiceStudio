import { useSyncExternalStore } from 'react';
import { subscribeWorkspaceConnection, workspaceConnected } from '@/lib/web-connection';
import { useQuery } from '@tanstack/react-query';
import { getNimiClient } from '@/lib/nimi-client';
import { useBackendStatus } from './use-backend-status';

export type TtsReadinessBlocker = 'engine' | 'loading' | 'cloning' | null;

export function useTtsReadiness(
  operation?: 'tts' | 'longform' | 'audiobook' | 'batch' | 'dub',
  _requireLocal?: boolean,
): Exclude<TtsReadinessBlocker, 'cloning'>;
export function useTtsReadiness(operation: string, _requireLocal?: boolean): TtsReadinessBlocker;
export function useTtsReadiness(operation = 'tts', _requireLocal = false): TtsReadinessBlocker {
  const backend = useBackendStatus();
  const connected = useSyncExternalStore(subscribeWorkspaceConnection, workspaceConnected);
  const config = useQuery({
    queryKey: ['nimi-ai-config'],
    queryFn: () => getNimiClient().aiConfig.get(),
    staleTime: 5000,
    refetchInterval: 15000,
  });
  if (!connected || backend.stage !== 'ready' || config.isLoading) return 'loading';
  const ready = new Set(
    config.data?.effectiveSelections
      .filter((item) => item.state === 'ready')
      .map((item) => item.capabilityContract),
  );
  if (!ready.has('audio.synthesize')) return 'engine';
  if (['clone', 'design', 'dub'].includes(operation) && !ready.has('voice.create')) return 'engine';
  return null;
}

/** Speaks with its own preset voices and cannot clone: the Clone page renders a preset instead. */
export function isPresetOnly(
  backend:
    | { supports_cloning?: boolean | null; preset_voices?: string[] | null }
    | null
    | undefined,
): boolean {
  return backend?.supports_cloning === false && Boolean(backend?.preset_voices?.length);
}
