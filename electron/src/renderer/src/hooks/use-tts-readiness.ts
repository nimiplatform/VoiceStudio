import { useSyncExternalStore } from 'react';
import { subscribeWorkspaceConnection, workspaceConnected } from '@/lib/web-connection';
import { useQuery } from '@tanstack/react-query';
import { getNimiClient } from '@/lib/nimi-client';
import { useBackendStatus } from './use-backend-status';

export type TtsReadinessBlocker = 'engine' | 'loading' | 'cloning' | null;

function useModelReadiness(slotId: 'speech' | 'voice', enabled: boolean) {
  const contract = slotId === 'speech' ? 'audio.synthesize' : 'voice.create';
  return useQuery({
    queryKey: ['nimi-ai-config', slotId],
    enabled,
    queryFn: async () => {
      const { effectiveSelections } = await getNimiClient().aiConfig.get({ slotId });
      return effectiveSelections.some(item => item.capabilityContract === contract && item.state === 'ready');
    },
    staleTime: 5000,
    refetchInterval: 15000,
  });
}

export function useTtsReadiness(
  operation?: 'tts' | 'longform' | 'audiobook' | 'batch' | 'dub',
  _requireLocal?: boolean,
): Exclude<TtsReadinessBlocker, 'cloning'>;
export function useTtsReadiness(operation: string, _requireLocal?: boolean): TtsReadinessBlocker;
export function useTtsReadiness(operation = 'tts', _requireLocal = false): TtsReadinessBlocker {
  const backend = useBackendStatus();
  const connected = useSyncExternalStore(subscribeWorkspaceConnection, workspaceConnected);
  const enabled = connected && backend.stage === 'ready';
  const needsVoice = ['clone', 'design', 'dub'].includes(operation);
  const speech = useModelReadiness('speech', enabled);
  const voice = useModelReadiness('voice', enabled && needsVoice);
  if (!enabled || speech.isLoading || (needsVoice && voice.isLoading)) return 'loading';
  if (!speech.data || (needsVoice && !voice.data)) return 'engine';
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
