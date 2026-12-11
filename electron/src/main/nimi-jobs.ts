import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createNimiLocalAppTextModel, type NimiAIConfigEffectiveSelection } from '@nimiplatform/sdk/ai';
import type { RegisteredNimiElectronAppBridge } from '@nimiplatform/kit/shell/electron/main';
import type {
  NimiLocalAppArtifactUploadMime,
  NimiLocalAppScenarioJobSpec,
} from '@nimiplatform/sdk/app';

export const VOICESTUDIO_AI_SLOTS = ['speech', 'transcribe', 'voice', 'text', 'separate'] as const;
export type VoiceStudioAiSlotId = (typeof VOICESTUDIO_AI_SLOTS)[number];

type Services = RegisteredNimiElectronAppBridge['services'];
type SpeechInput = {
  text: string;
  language?: string;
  speed?: number;
  instruction?: string;
  voiceAssetId?: string;
  reference?: ({ base64: string; uri?: never } | { uri: string; base64?: never }) & {
    mimeType: string;
    text: string;
  };
};
type AudioInput = { base64: string; mimeType: string; language?: string; timestamps?: boolean };
type AudioUploadMime = Extract<NimiLocalAppArtifactUploadMime, 'audio/wav' | 'audio/mpeg' | 'audio/flac'>;

function normalizeAudioUploadMime(mimeType: string): AudioUploadMime {
  const lower = mimeType.trim().toLowerCase().split(';', 1)[0]?.trim() ?? '';
  if (lower === 'audio/wav' || lower === 'audio/x-wav' || lower === 'audio/wave') return 'audio/wav';
  if (lower === 'audio/mpeg' || lower === 'audio/mp3') return 'audio/mpeg';
  if (lower === 'audio/flac' || lower === 'audio/x-flac') return 'audio/flac';
  throw new Error(`Unsupported audio upload MIME type: ${mimeType}`);
}

function mergeEffectiveSelections(
  snapshots: readonly (readonly NimiAIConfigEffectiveSelection[])[],
): NimiAIConfigEffectiveSelection[] {
  const byContract = new Map<string, NimiAIConfigEffectiveSelection>();
  for (const list of snapshots) {
    for (const item of list) {
      const existing = byContract.get(item.capabilityContract);
      if (!existing || (existing.state !== 'ready' && item.state === 'ready')) {
        byContract.set(item.capabilityContract, item);
      }
    }
  }
  return [...byContract.values()];
}

/** App business operations over the one protected Host. Never accepts routes or credentials. */
export class NimiJobs {
  private pending = new Set<AbortController>();
  private voices = new Map<string, string>();
  constructor(private readonly services: Services) {}

  invalidate(): void {
    for (const request of this.pending) request.abort();
    this.voices.clear();
  }

  async run(operation: string, input: unknown, signal: AbortSignal): Promise<unknown> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    this.pending.add(controller);
    try {
      controller.signal.throwIfAborted();
      if (!input || typeof input !== 'object') throw new Error('Invalid business input');
      switch (operation) {
        case 'recover-speech': {
          const { jobId } = input as { jobId: string };
          if (typeof jobId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(jobId)) {
            throw new Error('Invalid speech job');
          }
          const result = await this.services.ai.scenarioJobs.get(jobId);
          if (result.job.scenarioType !== 'speech-synthesize' || result.job.status !== 'completed') {
            throw new Error('Only a completed speech job can be recovered');
          }
          const audio = result.job.artifacts.find((item) => item.mimeType.startsWith('audio/'));
          if (!audio) throw new Error('Completed speech job has no audio');
          return { ...(await this.artifact(audio.artifactId, controller.signal)), jobId };
        }
        case 'status': {
          const selections = await this.readDeclaredEffectiveSelections();
          return {
            fingerprint: createHash('sha256').update(JSON.stringify(selections)).digest('hex'),
            effectiveSelections: selections.map(({ capabilityContract, state, reasons }) => ({
              capabilityContract,
              state,
              reasons,
            })),
          };
        }
        case 'synthesize':
          return await this.synthesize(input as SpeechInput, controller.signal);
        case 'transcribe':
          return await this.transcribe(input as AudioInput, controller.signal);
        case 'translate': {
          const { text, instruction, json } = input as {
            text: string;
            instruction: string;
            json?: boolean;
          };
          if (typeof text !== 'string' || typeof instruction !== 'string') {
            throw new Error('Invalid translation input');
          }
          const result = await createNimiLocalAppTextModel(this.services.ai, {
            slotId: 'text',
          }).generateText({
            messages: [
              { role: 'system', content: [{ type: 'text', text: instruction }] },
              { role: 'user', content: [{ type: 'text', text }] },
            ],
            signal: controller.signal,
            ...(json ? { responseFormat: { type: 'json-object' as const } } : {}),
          });
          controller.signal.throwIfAborted();
          return { text: result.text };
        }
        case 'separate': {
          const audio = input as AudioInput;
          if (audio.mimeType !== 'audio/wav') {
            throw new Error('The separation worker must provide WAV audio');
          }
          const uploaded = await this.services.ai.artifacts.uploadStream({
            body: this.audioBytes(audio),
            mimeType: 'audio/wav',
            signal: controller.signal,
          });
          controller.signal.throwIfAborted();
          let prepared = await this.services.ai.artifacts.upload({
            source: { kind: 'artifact', artifactId: uploaded.artifactId },
            mimeType: 'audio/wav',
            audioPreparation: { profile: 'canonical-pcm-v1' },
          });
          controller.signal.throwIfAborted();
          const channels = prepared.audioInfo?.channels;
          if (channels !== 1 && channels !== 2) {
            throw new Error('Separation needs canonical mono or stereo audio');
          }
          if (prepared.audioInfo?.sampleRateHz !== 44100 || channels === 1) {
            prepared = await this.services.ai.artifacts.upload({
              mimeType: 'audio/wav',
              source: { kind: 'artifact', artifactId: prepared.artifactId },
              audioPreparation: {
                profile: 'canonical-pcm-v1',
                targetSampleRateHz: 44100,
                channelMode: channels === 1 ? 'MONO_TO_STEREO' : 'PRESERVE',
              },
            });
            controller.signal.throwIfAborted();
          }
          const result = await this.job(
            {
              type: 'audio-separate',
              mimeType: audio.mimeType,
              inputs: [{ role: 'source', mediaKind: 'audio', ref: { artifactId: prepared.artifactId } }],
            },
            controller.signal,
            'separate',
          );
          const pair = result.job.audioSeparation;
          if (!pair) throw new Error('Nimi did not return a complete separation result');
          const vocals = await this.artifact(pair.vocalsArtifactId, controller.signal);
          const background = await this.artifact(pair.backgroundArtifactId, controller.signal);
          return { vocals, background };
        }
        default:
          throw new Error(`Unknown VoiceStudio business operation: ${operation}`);
      }
    } finally {
      this.pending.delete(controller);
      signal.removeEventListener('abort', abort);
    }
  }

  private async readDeclaredEffectiveSelections(): Promise<readonly NimiAIConfigEffectiveSelection[]> {
    const snapshots = await Promise.all(
      VOICESTUDIO_AI_SLOTS.map((slotId) =>
        this.services.aiConfig
          .get({ slotId })
          .then((snap) => snap.effectiveSelections ?? [])
          .catch(() => [] as readonly NimiAIConfigEffectiveSelection[]),
      ),
    );
    const merged = mergeEffectiveSelections(snapshots);
    if (merged.length > 0) return merged;
    const fallback = await this.services.aiConfig.get();
    return fallback.effectiveSelections ?? [];
  }

  private async readVoiceSlotSelections(): Promise<readonly NimiAIConfigEffectiveSelection[]> {
    const voiceSnapshot = await this.services.aiConfig.get({ slotId: 'voice' });
    const voiceSelections = voiceSnapshot.effectiveSelections ?? [];
    if (voiceSelections.some((item) => item.capabilityContract === 'voice.create')) {
      return voiceSelections;
    }
    const fallback = await this.services.aiConfig.get().catch(() => null);
    return fallback?.effectiveSelections ?? voiceSelections;
  }

  private audioBytes(input: AudioInput): Uint8Array {
    if (typeof input.base64 !== 'string' || typeof input.mimeType !== 'string') {
      throw new Error('Audio bytes and MIME type are required');
    }
    const bytes = Buffer.from(input.base64, 'base64');
    if (!bytes.length || bytes.length > 32 * 1024 * 1024) {
      throw new Error('Audio must be between 1 byte and 32 MiB');
    }
    return bytes;
  }

  private async job(
    spec: NimiLocalAppScenarioJobSpec,
    signal: AbortSignal,
    slotId: VoiceStudioAiSlotId,
  ) {
    signal.throwIfAborted();
    const submitted = await this.services.ai.scenarioJobs.submit(spec, { selection: { slotId } });
    const id = submitted.job.jobId;
    console.info(`[Nimi ${spec.type}] submitted ${id}`);
    let terminal = false;
    const cancel = () => {
      void this.services.ai.scenarioJobs.cancel(id, 'VoiceStudio task cancelled').catch(() => {});
    };
    signal.addEventListener('abort', cancel, { once: true });
    try {
      if (signal.aborted) {
        cancel();
        signal.throwIfAborted();
      }
      for (;;) {
        const result = await this.services.ai.scenarioJobs.get(id);
        signal.throwIfAborted();
        if (result.job.status === 'completed') {
          terminal = true;
          return result;
        }
        if (['failed', 'canceled', 'timeout'].includes(result.job.status)) {
          terminal = true;
          throw new Error(`${result.job.reasonCode}: ${result.job.reasonDetail || result.job.status}`);
        }
        await delay(400, undefined, { signal });
      }
    } catch (error) {
      if (!terminal) {
        await this.services.ai.scenarioJobs
          .cancel(id, 'VoiceStudio could not finish receiving this job')
          .catch(() => {});
      }
      throw new Error(
        `${spec.type} job ${id}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  }

  private async artifact(id: string, signal: AbortSignal) {
    signal.throwIfAborted();
    const relativePath = `transfers/${id}`;
    const stage = async <T>(name: string, work: () => Promise<T>): Promise<T> => {
      try {
        return await work();
      } catch (error) {
        throw new Error(
          `Artifact ${id} ${name}: ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }
    };
    const asset = await stage('adopt', () =>
      this.services.storage.assets.adoptArtifact({ artifactId: id, relativePath, overwrite: true }),
    );
    try {
      return await stage('read', async () => {
        const result = await stage('open read stream', () =>
          this.services.storage.assets.read({ relativePath: asset.relativePath }),
        );
        const chunks: Uint8Array[] = [];
        let received = 0;
        try {
          for await (const chunk of result.body) {
            signal.throwIfAborted();
            chunks.push(chunk);
            received += chunk.byteLength;
          }
        } catch (error) {
          throw new Error(
            `Stream ended with an error after ${received} bytes: ${error instanceof Error ? error.message : String(error)}`,
            { cause: error },
          );
        }
        signal.throwIfAborted();
        const bytes = Buffer.concat(chunks);
        if (!bytes.length) throw new Error('Nimi returned an empty audio artifact');
        return { base64: bytes.toString('base64'), mimeType: asset.mediaType || 'audio/wav' };
      });
    } finally {
      await stage('remove temporary copy', () =>
        this.services.storage.assets.remove(asset.relativePath),
      );
    }
  }

  private async synthesize(input: SpeechInput, signal: AbortSignal) {
    if (typeof input.text !== 'string' || !input.text.trim()) {
      throw new Error('Speech text is required');
    }
    let voiceId = input.voiceAssetId;
    if (voiceId && typeof voiceId !== 'string') throw new Error('Invalid saved Nimi voice identity');
    if (!voiceId && (input.reference || input.instruction?.trim())) {
      const effectiveSelections = await this.readVoiceSlotSelections();
      let referenceText = input.reference?.text || '';
      if (input.reference) {
        const selected = effectiveSelections.find((item) => item.capabilityContract === 'voice.create');
        const resource = selected?.resource;
        const capabilityProfile =
          (resource?.oneofKind === 'cloud'
            ? resource.cloud.target?.capabilityProfile
            : resource?.oneofKind === 'external'
              ? resource.external.target?.capabilityProfile
              : resource?.oneofKind === 'local'
                ? resource.local.capabilityProfile
                : undefined) ?? selected?.capabilityProfile;
        const audioRole = capabilityProfile?.inputRoles?.find(
          (role) => (role.role === 'reference' || role.role === 'source') && role.mediaKind === 'audio',
        );
        const textMode =
          capabilityProfile?.detail?.oneofKind === 'speech'
            ? capabilityProfile.detail.speech.referenceTextMode
            : undefined;
        const localAudioSupported =
          resource?.oneofKind === 'local' &&
          (resource.local.configuredFeatures.includes('input.audio') ||
            resource.local.implementationSupportedFeatures.includes('input.audio'));
        if (audioRole) {
          const supportsUri =
            audioRole.carrierMode === 'https_url_only' ||
            audioRole.carrierMode === 'artifact_or_https_url';
          const supportsArtifact =
            audioRole.carrierMode === 'artifact_only' ||
            audioRole.carrierMode === 'artifact_or_https_url';
          if (input.reference.uri ? !supportsUri : !supportsArtifact) {
            throw new Error(
              input.reference.uri
                ? 'This voice configuration does not accept audio URLs.'
                : 'This voice configuration requires a public audio URL. Choose a URL reference or a configuration that accepts files.',
            );
          }
          if (
            audioRole.acceptedMimeTypes.length &&
            !audioRole.acceptedMimeTypes.includes(input.reference.mimeType)
          ) {
            throw new Error(
              `This voice configuration does not accept ${input.reference.mimeType}.`,
            );
          }
          if (textMode === 'unsupported') referenceText = '';
          if (textMode === 'required' && !referenceText.trim()) {
            throw new Error('This voice configuration requires the reference transcript.');
          }
        } else if (!localAudioSupported || input.reference.uri) {
          throw new Error(
            'The selected voice configuration does not describe its reference-audio inputs. Review Nimi AI settings.',
          );
        }
      }
      const key = createHash('sha256')
        .update(
          JSON.stringify({
            reference: input.reference,
            instruction: input.instruction,
            language: input.language,
            selections: effectiveSelections,
          }),
        )
        .digest('hex');
      voiceId = input.reference ? this.voices.get(key) : undefined;
      if (!voiceId) {
        let spec: NimiLocalAppScenarioJobSpec;
        if (input.reference) {
          let ref: { readonly httpsUrl: string } | { readonly artifactId: string };
          if (input.reference.uri) {
            ref = { httpsUrl: input.reference.uri };
          } else {
            const uploaded = await this.services.ai.artifacts.uploadStream({
              mimeType: normalizeAudioUploadMime(input.reference.mimeType),
              body: this.audioBytes(input.reference as AudioInput),
              signal,
            });
            signal.throwIfAborted();
            ref = { artifactId: uploaded.artifactId };
          }
          spec = {
            type: 'voice-create',
            creationSource: 'reference-audio',
            inputs: [{ role: 'reference', mediaKind: 'audio', ref }],
            text: referenceText,
            languageHints: [],
            preferredName: 'VoiceStudio',
          };
        } else {
          spec = {
            type: 'voice-create',
            creationSource: 'text-description',
            instructionText: input.instruction!,
            previewText: 'This is a preview of my voice.',
            language: 'en',
            preferredName: 'VoiceStudio',
          };
        }
        const created = await this.job(spec, signal, 'voice');
        voiceId = created.voiceReference?.voiceAssetId;
        if (!voiceId || created.asset?.status !== 'active') {
          throw new Error('Nimi voice creation returned no active voice');
        }
        if (input.reference) this.voices.set(key, voiceId);
      }
    }
    const result = await this.job(
      {
        type: 'speech-synthesize',
        text: input.text,
        language: input.language || '',
        audioFormat: 'wav',
        emotion: '',
        timingMode: 'none',
        voiceRef: voiceId ? { type: 'voice-asset', id: voiceId } : null,
        voiceRenderHints: null,
      },
      signal,
      'speech',
    );
    const artifact = result.job.artifacts.find((item) => item.mimeType.startsWith('audio/'));
    if (!artifact) throw new Error('Nimi synthesis returned no audio artifact');
    try {
      return {
        ...(await this.artifact(artifact.artifactId, signal)),
        sampleRate: artifact.sampleRateHz,
        channels: artifact.channels,
        jobId: result.job.jobId,
        voiceAssetId: voiceId || '',
      };
    } catch (error) {
      throw new Error(
        `Receive audio from completed job ${result.job.jobId}, artifact ${artifact.artifactId}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
  }

  private async transcribe(input: AudioInput, signal: AbortSignal) {
    const uploaded = await this.services.ai.artifacts.uploadStream({
      mimeType: normalizeAudioUploadMime(input.mimeType),
      body: this.audioBytes(input),
      signal,
    });
    signal.throwIfAborted();
    const result = await this.job(
      {
        type: 'speech-transcribe',
        mimeType: input.mimeType,
        inputs: [{ role: 'source', mediaKind: 'audio', ref: { artifactId: uploaded.artifactId } }],
        language: input.language || '',
        timestamps: input.timestamps ?? false,
        prompt: '',
        responseFormat: '',
      },
      signal,
      'transcribe',
    );
    if (!result.job.transcription) throw new Error('Nimi returned no typed transcription');
    return result.job.transcription;
  }
}
