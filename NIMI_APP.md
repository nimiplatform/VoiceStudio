# VoiceStudio

Create reusable voice profiles, synthesize natural speech, produce multi-speaker stories and audiobooks, transcribe recordings, and dub video in one desktop audio workspace powered by Nimi.

## What you can do

- **Voice cloning & speech synthesis**: Clone a voice from reference audio, save reusable profiles with speaking directions, and generate speech takes with waveform playback and local export.
- **Stories & audiobooks**: Arrange multi-speaker dialogue and book chapters with emotion cues, voice assignments, and section-by-section rendering.
- **Speech transcription & dictation**: Transcribe audio files or live microphone input with searchable history, waveform playback, and plain-text or SRT subtitle export.
- **Video & audio dubbing**: Separate vocals, transcribe source dialogue, translate segments, review timing on the timeline, and generate dubbed audio tracks.

## Getting started

1. Open **VoiceStudio** from **Nimi Home** and keep Nimi running while working.
2. Open **Settings → Models** inside VoiceStudio to choose your Nimi AI models for **Audio Synthesize**, **Voice Create**, **Audio Transcribe**, **Text Generate**, and **Audio Separate**. There is no separate VoiceStudio account and no automatic cloud fallback.
3. Select a workspace from the left sidebar, provide your script, reference audio, or media file, and preview the output before exporting.

> Voice cloning, story/audiobook narration, and dubbing synthesis require a matching **Voice Create** and **Audio Synthesize** model family in Nimi. Mismatched model families fail explicitly with `ai-voice-target-model-mismatch`.

## Platform & model requirements

- **Supported desktop target**: Currently distributed for **Windows x64** PCs through Nimi Home. macOS and Linux native packages are not yet released.
- **Companion clients**: Browser companion access (`voicestudio.workspace.v2`) and Android builds are not yet publicly released. Public remote access requires a future post-0.5.9 PC release and separate Nimi Registry admission.
- **Model behavior varies**: Available languages, timestamps, voice controls, and output formats depend on the Nimi Local or Cloud models you select. Review pronunciation, transcripts, and subtitle timing before publishing.

## Data handling & synthetic audio notice

- **Local workspace storage**: Voices, projects, recordings, and generated outputs stay on your PC in `%APPDATA%/OmniVoice`. Keep backups of original recordings and export finished work before moving or clearing local data.
- **AI routing**: Model inference follows the Nimi Local or Cloud resources you configure. When you choose a Cloud model, only the input required for that task is sent to the selected service; storing projects locally does not mean inference runs locally.
- **Synthetic voice responsibility**: Generated voices are synthetic. Only clone voices when you have permission to use the reference audio, and make synthetic origin clear when sharing outputs.
- **Optional diagnostics**: Anonymous usage stats and crash diagnostics remain off unless you explicitly opt in inside Settings.

## License & support

VoiceStudio for Nimi is adapted from the open-source [VoiceStudio](https://github.com/debpalash/VoiceStudio) project and distributed under **AGPL-3.0-only**. For help or bug reports, open an issue at [github.com/nimiplatform/VoiceStudio/issues](https://github.com/nimiplatform/VoiceStudio/issues) with the task, input format, and error message; do not include private recordings or credentials.
