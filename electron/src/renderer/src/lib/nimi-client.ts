import { getNimiShell, type NimiDeclaredAiSlot } from '@nimiplatform/app-shell';
import type { NimiAIConfigEffectiveSelection, NimiAIConfigSnapshot } from '@nimiplatform/sdk/ai';

const shellBootstrap =
  typeof __NIMI_APP_SHELL_BOOTSTRAP__ !== 'undefined' ? __NIMI_APP_SHELL_BOOTSTRAP__ : undefined;

export const NIMI_APP_ID = shellBootstrap?.appId ?? '';

export const NIMI_AI_SLOTS: readonly NimiDeclaredAiSlot[] = shellBootstrap?.aiSlots ?? [];

export const NIMI_CAPABILITIES: readonly string[] = NIMI_AI_SLOTS.map(
  (slot) => slot.capabilityContract,
);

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
          : (shell?.snapshot.issue?.actionHint ?? shell?.snapshot.issue?.message ?? undefined),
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
