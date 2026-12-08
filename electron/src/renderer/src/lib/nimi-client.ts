import { getNimiShell, type NimiDeclaredAiSlot } from '@nimiplatform/app-shell';
import type { NimiAIConfigEffectiveSelection, NimiAIConfigSnapshot } from '@nimiplatform/sdk/ai';

export const NIMI_APP_ID = 'nimiplatform.voicestudio';

export const NIMI_AI_SLOTS: readonly NimiDeclaredAiSlot[] = [
  {
    slotId: 'speech',
    capabilityContract: 'audio.synthesize',
    label: 'Speech synthesis',
    required: true,
  },
  {
    slotId: 'transcribe',
    capabilityContract: 'audio.transcribe',
    label: 'Speech transcription',
    required: false,
  },
  {
    slotId: 'voice',
    capabilityContract: 'voice.create',
    label: 'Voice cloning',
    required: false,
  },
  {
    slotId: 'text',
    capabilityContract: 'text.generate',
    label: 'Translation & editing',
    required: false,
  },
  {
    slotId: 'separate',
    capabilityContract: 'audio.separate',
    label: 'Audio separation',
    required: false,
  },
];

export const NIMI_CAPABILITIES = [
  'audio.synthesize',
  'audio.transcribe',
  'voice.create',
  'text.generate',
  'audio.separate',
] as const;

export interface VoiceStudioNimiClient {
  readonly auth: {
    status(): Promise<{ sessionBound: boolean; actionHint?: string }>;
  };
  readonly aiConfig: {
    get(query?: { slotId?: string }): Promise<NimiAIConfigSnapshot>;
  };
}

const client: VoiceStudioNimiClient = {
  auth: {
    async status() {
      const shell = getNimiShell();
      const connected = Boolean(shell?.scope);
      return {
        sessionBound: connected,
        actionHint: connected
          ? undefined
          : shell?.snapshot.issue?.actionHint ?? shell?.snapshot.issue?.message ?? undefined,
      };
    },
  },
  aiConfig: {
    async get(query?: { slotId?: string }): Promise<NimiAIConfigSnapshot> {
      const runtimeClient = getNimiShell()?.scope?.client;
      if (!runtimeClient?.aiConfig) {
        throw new Error('Nimi runtime session unavailable');
      }
      if (query?.slotId) {
        return runtimeClient.aiConfig.get(query);
      }
      const [defaultSnapshot, ...slotSnapshots] = await Promise.all([
        runtimeClient.aiConfig.get().catch(() => null),
        ...NIMI_AI_SLOTS.map((slot) =>
          runtimeClient.aiConfig.get({ slotId: slot.slotId }).catch(() => null),
        ),
      ]);
      const valid = [defaultSnapshot, ...slotSnapshots].filter(
        (item): item is NimiAIConfigSnapshot => item !== null,
      );
      if (valid.length === 0) {
        return runtimeClient.aiConfig.get();
      }
      const byContract = new Map<string, NimiAIConfigEffectiveSelection>();
      for (const snapshot of valid) {
        for (const selection of snapshot.effectiveSelections ?? []) {
          const existing = byContract.get(selection.capabilityContract);
          if (!existing || (existing.state !== 'ready' && selection.state === 'ready')) {
            byContract.set(selection.capabilityContract, selection);
          }
        }
      }
      const base = defaultSnapshot ?? valid[0]!;
      return {
        ...base,
        effectiveSelections: [...byContract.values()],
      };
    },
  },
};

export function getNimiClient(): VoiceStudioNimiClient {
  return client;
}
