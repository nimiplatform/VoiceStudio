import { describe, expect, it, vi } from 'vitest';
import type { RegisteredNimiElectronAppBridge } from '@nimiplatform/kit/shell/electron/main';
import { NimiJobs } from './nimi-jobs';

describe('VoiceStudio model availability', () => {
  it('reads only the requested model and ignores unrelated capabilities in its snapshot', async () => {
    const get = vi.fn(async ({ slotId }: { slotId: string }) => ({
      effectiveSelections: [
        { capabilityContract: 'audio.transcribe', state: slotId === 'transcribe' ? 'blocked' : 'ready', reasons: [] },
        { capabilityContract: 'audio.synthesize', state: 'ready', reasons: [] },
      ],
    }));
    const host = new NimiJobs({ aiConfig: { get } } as unknown as RegisteredNimiElectronAppBridge['services']);
    const signal = new AbortController().signal;
    const status = await host.run('status', { capabilities: ['audio.transcribe'] }, signal);
    expect(get.mock.calls).toEqual([[{ slotId: 'transcribe' }]]);
    expect(status).toMatchObject({
      effectiveSelections: [{ capabilityContract: 'audio.transcribe', state: 'blocked' }],
    });
  });

  it('does not borrow a global voice profile when the voice slot has none', async () => {
    const get = vi.fn(async () => ({ effectiveSelections: [] }));
    const host = new NimiJobs({ aiConfig: { get } } as unknown as RegisteredNimiElectronAppBridge['services']);
    await expect(host.run('synthesize', {
      text: 'Hello',
      reference: { base64: 'AQ==', mimeType: 'audio/wav', text: 'Reference' },
    }, new AbortController().signal)).rejects.toThrow(/reference-audio/);
    expect(get.mock.calls).toEqual([[{ slotId: 'voice' }]]);
  });
});

describe('Nimi business artifact custody', () => {
  it.each([
    [1, 24000],
    [2, 48000],
    [2, 44100],
  ])(
    'submits separation using canonical owned audio inputs and explicit slot (%i channels, %i Hz)',
    async (channels, rate) => {
      const uploadStream = vi.fn(async (_input: { body: Uint8Array }) => ({ artifactId: 'raw-input' }));
      const upload = vi.fn(async (input) => ({
        artifactId: input.source.artifactId === 'prepared-input' ? 'stereo-input' : 'prepared-input',
        audioInfo: {
          channels: input.source.artifactId === 'prepared-input' ? 2 : channels,
          sampleRateHz: input.source.artifactId === 'prepared-input' ? 44100 : rate,
          frameCount: rate,
          durationMs: 1000,
        },
      }));
      const submit = vi.fn(async () => ({ job: { jobId: 'separation-job' } }));
      const services = {
        ai: {
          artifacts: { upload, uploadStream },
          scenarioJobs: {
            submit,
            get: async () => ({
              job: {
                status: 'completed',
                audioSeparation: { vocalsArtifactId: 'vocals', backgroundArtifactId: 'background' },
              },
            }),
          },
        },
        storage: {
          assets: {
            adoptArtifact: async ({ artifactId }: { artifactId: string }) => ({
              relativePath: `${artifactId}.wav`,
            }),
            read: async () => ({
              body: (async function* () {
                yield new Uint8Array([1]);
              })(),
            }),
            remove: async () => ({}),
          },
        },
      } as unknown as RegisteredNimiElectronAppBridge['services'];
      await new NimiJobs(services).run(
        'separate',
        { base64: 'AQ==', mimeType: 'audio/wav' },
        new AbortController().signal,
      );
      expect(Array.from(uploadStream.mock.calls[0][0].body)).toEqual([1]);
      expect(upload.mock.calls[0][0]).toMatchObject({
        source: { kind: 'artifact', artifactId: 'raw-input' },
        mimeType: 'audio/wav',
        audioPreparation: { profile: 'canonical-pcm-v1' },
      });
      const converted = channels === 1 || rate !== 44100;
      expect(upload).toHaveBeenCalledTimes(converted ? 2 : 1);
      if (converted) {
        expect(upload.mock.calls[1][0]).toMatchObject({
          source: { kind: 'artifact', artifactId: 'prepared-input' },
          audioPreparation: {
            targetSampleRateHz: 44100,
            channelMode: channels === 1 ? 'MONO_TO_STEREO' : 'PRESERVE',
          },
        });
      }
      expect(submit).toHaveBeenCalledWith(
        {
          type: 'audio-separate',
          mimeType: 'audio/wav',
          inputs: [
            {
              role: 'source',
              mediaKind: 'audio',
              ref: { artifactId: converted ? 'stereo-input' : 'prepared-input' },
            },
          ],
        },
        { selection: { slotId: 'separate' } },
      );
    },
  );

  it('does not submit separation after cancellation during audio preparation', async () => {
    const controller = new AbortController();
    const submit = vi.fn();
    const services = {
      ai: {
        artifacts: {
          uploadStream: async () => ({ artifactId: 'raw-input' }),
          upload: async () => {
            controller.abort();
            return { artifactId: 'prepared-input', audioInfo: { channels: 2 } };
          },
        },
        scenarioJobs: { submit },
      },
    } as unknown as RegisteredNimiElectronAppBridge['services'];
    await expect(
      new NimiJobs(services).run('separate', { base64: 'AQ==', mimeType: 'audio/wav' }, controller.signal),
    ).rejects.toThrow();
    expect(submit).not.toHaveBeenCalled();
  });

  it('uploads audio bytes before submitting speech-transcribe with explicit transcribe slot', async () => {
    const upload = vi.fn(async (_input: { mimeType: string; body: Uint8Array }) => ({
      artifactId: 'asr-audio-1',
    }));
    const submit = vi.fn(async (_spec: unknown, _options?: unknown) => ({ job: { jobId: 'asr-job' } }));
    const get = vi.fn(async () => ({
      job: { status: 'completed', transcription: { text: 'hello world', language: 'en' } },
    }));
    const services = {
      ai: { artifacts: { uploadStream: upload }, scenarioJobs: { submit, get, cancel: vi.fn() } },
    } as unknown as RegisteredNimiElectronAppBridge['services'];

    const result = await new NimiJobs(services).run(
      'transcribe',
      { base64: 'AQID', mimeType: 'audio/wav', language: 'en', timestamps: true },
      new AbortController().signal,
    );

    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.mock.calls[0]?.[0].mimeType).toBe('audio/wav');
    expect(Array.from(upload.mock.calls[0]?.[0].body ?? [])).toEqual([1, 2, 3]);
    expect(submit).toHaveBeenCalledWith(
      {
        type: 'speech-transcribe',
        mimeType: 'audio/wav',
        inputs: [{ role: 'source', mediaKind: 'audio', ref: { artifactId: 'asr-audio-1' } }],
        language: 'en',
        timestamps: true,
        prompt: '',
        responseFormat: '',
      },
      { selection: { slotId: 'transcribe' } },
    );
    expect(result).toEqual({ text: 'hello world', language: 'en' });
  });

  it('maps URI transcripts from capabilityProfile metadata and reuses an owned saved asset', async () => {
    const submit = vi.fn(async (spec: { type: string }, _options?: unknown) => ({
      job: { jobId: spec.type },
    }));
    const get = vi.fn(async (id) =>
      id === 'voice-create'
        ? {
            job: { status: 'completed' },
            voiceReference: { voiceAssetId: 'voice-owned' },
            asset: { status: 'active' },
          }
        : {
            job: {
              jobId: 'synth-job',
              status: 'completed',
              artifacts: [{ artifactId: 'audio', mimeType: 'audio/wav' }],
            },
          },
    );
    const services = {
      aiConfig: {
        get: vi.fn(async () => ({
          effectiveSelections: [
            {
              capabilityContract: 'voice.create',
              resource: {
                oneofKind: 'cloud',
                cloud: {
                  target: {
                    capabilityProfile: {
                      inputRoles: [
                        {
                          role: 'reference',
                          mediaKind: 'audio',
                          carrierMode: 'https_url_only',
                          acceptedMimeTypes: ['audio/wav'],
                        },
                      ],
                      detail: {
                        oneofKind: 'speech',
                        speech: { referenceTextMode: 'unsupported' },
                      },
                    },
                  },
                },
              },
            },
          ],
        })),
      },
      ai: { scenarioJobs: { submit, get, cancel: vi.fn() } },
      storage: {
        assets: {
          adoptArtifact: async () => ({ relativePath: 'audio.wav' }),
          read: async () => ({
            body: (async function* () {
              yield new Uint8Array([1]);
            })(),
          }),
          remove: async () => ({}),
        },
      },
    } as unknown as RegisteredNimiElectronAppBridge['services'];
    const host = new NimiJobs(services);
    const signal = new AbortController().signal;
    const result = await host.run(
      'synthesize',
      {
        text: 'New speech.',
        reference: {
          uri: 'https://example.com/audio.wav',
          mimeType: 'audio/wav',
          text: 'Business transcript.',
        },
      },
      signal,
    );
    expect(submit.mock.calls[0][0]).toMatchObject({
      type: 'voice-create',
      creationSource: 'reference-audio',
      inputs: [
        {
          role: 'reference',
          mediaKind: 'audio',
          ref: { httpsUrl: 'https://example.com/audio.wav' },
        },
      ],
      text: '',
    });
    expect(submit.mock.calls[0][1]).toEqual({ selection: { slotId: 'voice' } });
    expect(submit.mock.calls[1][1]).toEqual({ selection: { slotId: 'speech' } });
    expect(result).toMatchObject({ voiceAssetId: 'voice-owned' });
    submit.mockClear();
    await host.run('synthesize', { text: 'Another line.', voiceAssetId: 'voice-owned' }, signal);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0][0]).toMatchObject({
      type: 'speech-synthesize',
      voiceRef: { type: 'voice-asset', id: 'voice-owned' },
    });
    expect(submit.mock.calls[0][1]).toEqual({ selection: { slotId: 'speech' } });
    submit.mockClear();
    await expect(
      host.run(
        'synthesize',
        { text: 'No upload.', reference: { base64: 'AQ==', mimeType: 'audio/wav', text: '' } },
        signal,
      ),
    ).rejects.toThrow('public audio URL');
    expect(submit).not.toHaveBeenCalled();
  });

  it('uploads local reference-audio bytes as an artifact when configuredFeatures declares input.audio', async () => {
    const upload = vi.fn(async (_input: { mimeType: string; body: Uint8Array }) => ({
      artifactId: 'ref-audio-1',
    }));
    const submit = vi.fn(async (spec: { type: string }, _options?: unknown) => ({
      job: { jobId: spec.type },
    }));
    const get = vi.fn(async (id) =>
      id === 'voice-create'
        ? {
            job: { status: 'completed' },
            voiceReference: { voiceAssetId: 'local-voice' },
            asset: { status: 'active' },
          }
        : {
            job: {
              jobId: 'synth-job',
              status: 'completed',
              artifacts: [{ artifactId: 'audio', mimeType: 'audio/wav' }],
            },
          },
    );
    const services = {
      aiConfig: {
        get: vi.fn(async () => ({
          effectiveSelections: [
            {
              capabilityContract: 'voice.create',
              resource: {
                oneofKind: 'local',
                local: {
                  configuredFeatures: ['input.audio'],
                  implementationSupportedFeatures: ['input.audio'],
                },
              },
            },
          ],
        })),
      },
      ai: { artifacts: { uploadStream: upload }, scenarioJobs: { submit, get, cancel: vi.fn() } },
      storage: {
        assets: {
          adoptArtifact: async () => ({ relativePath: 'audio.wav' }),
          read: async () => ({
            body: (async function* () {
              yield new Uint8Array([1]);
            })(),
          }),
          remove: async () => ({}),
        },
      },
    } as unknown as RegisteredNimiElectronAppBridge['services'];
    const result = await new NimiJobs(services).run(
      'synthesize',
      {
        text: 'Hello local reference.',
        reference: { base64: 'AQ==', mimeType: 'audio/wav', text: 'Reference line.' },
      },
      new AbortController().signal,
    );
    expect(upload).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[0][0]).toMatchObject({
      type: 'voice-create',
      creationSource: 'reference-audio',
      inputs: [{ role: 'reference', mediaKind: 'audio', ref: { artifactId: 'ref-audio-1' } }],
    });
    expect(submit.mock.calls[0][1]).toEqual({ selection: { slotId: 'voice' } });
    expect(submit.mock.calls[1][1]).toEqual({ selection: { slotId: 'speech' } });
    expect(result).toMatchObject({ voiceAssetId: 'local-voice' });
  });

  it('passes slotId text when running translate via text model stream', async () => {
    const streamTurn = vi.fn(async () => ({
      async *[Symbol.asyncIterator]() {
        yield { type: 'delta', text: 'Bonjour' };
        yield { type: 'completed', finishReason: 'stop' };
      },
      cancel: vi.fn(async () => {}),
    }));
    const services = {
      ai: { text: { streamTurn } },
    } as unknown as RegisteredNimiElectronAppBridge['services'];

    const result = await new NimiJobs(services).run(
      'translate',
      { text: 'Hello', instruction: 'Translate to French.' },
      new AbortController().signal,
    );

    expect(streamTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: { slotId: 'text' },
      }),
    );
    expect(result).toEqual({ text: 'Bonjour' });
  });

  it('reads and removes the canonical path returned by adoption', async () => {
    const read = vi.fn(async () => ({
      body: (async function* () {
        yield new Uint8Array([1, 2, 3]);
      })(),
    }));
    const remove = vi.fn(async () => ({ removed: true }));
    const services = {
      ai: {
        scenarioJobs: {
          get: vi.fn(async () => ({
            job: {
              scenarioType: 'speech-synthesize',
              status: 'completed',
              artifacts: [{ artifactId: 'artifact', mimeType: 'audio/wav' }],
            },
          })),
        },
      },
      storage: {
        assets: {
          adoptArtifact: vi.fn(async () => ({
            relativePath: 'transfers/artifact.wav',
            mediaType: 'audio/wav',
          })),
          read,
          remove,
        },
      },
    } as unknown as RegisteredNimiElectronAppBridge['services'];
    const result = await new NimiJobs(services).run(
      'recover-speech',
      { jobId: 'completed-job' },
      new AbortController().signal,
    );
    expect(read).toHaveBeenCalledWith({ relativePath: 'transfers/artifact.wav' });
    expect(remove).toHaveBeenCalledWith('transfers/artifact.wav');
    expect(result).toMatchObject({ base64: 'AQID', mimeType: 'audio/wav', jobId: 'completed-job' });
  });

  it('cannot recover an unfinished or non-speech job as audio', async () => {
    const adoptArtifact = vi.fn();
    const services = {
      ai: {
        scenarioJobs: {
          get: vi.fn(async () => ({
            job: { scenarioType: 'speech-synthesize', status: 'running' },
          })),
        },
      },
      storage: { assets: { adoptArtifact } },
    } as unknown as RegisteredNimiElectronAppBridge['services'];
    await expect(
      new NimiJobs(services).run('recover-speech', { jobId: 'running-job' }, new AbortController().signal),
    ).rejects.toThrow('completed');
    expect(adoptArtifact).not.toHaveBeenCalled();
  });
});
