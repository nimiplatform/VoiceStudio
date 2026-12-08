# VoiceStudio

Create reusable voice profiles, synthesize natural speech, produce multi-speaker stories and audiobooks, transcribe recordings, and dub video in one desktop audio workspace powered by Nimi.

## What you can do

- **Voice cloning & speech synthesis**: Clone a voice from reference audio, save reusable profiles with speaking directions, and generate speech takes with waveform playback and local export.
- **Stories & audiobooks**: Arrange multi-speaker dialogue and book chapters with emotion cues, voice assignments, and section-by-section rendering.
- **Speech transcription & dictation**: Transcribe audio files or live microphone input with searchable history, waveform playback, and plain-text or SRT subtitle export.
- **Video & audio dubbing**: Separate vocals, transcribe source dialogue, translate segments, review timing on the timeline, and generate dubbed audio tracks.

## Getting started

1. Open VoiceStudio on your Windows PC and keep Nimi Home running. In **Settings → Models**, choose **Audio Transcribe** for recordings or **Audio Synthesize** for narration. You can also apply the models currently selected on this device.
2. Open **Transcribe**, choose **Upload audio** and select a recording. Review and edit the transcript, then export plain text. SRT export requires timestamps from the recognition model.
3. To work in a connected browser, keep the desktop VoiceStudio workspace open. Sign in to the Web App with Nimi, then allow this browser source to use the VoiceStudio PC workspace in **Home → Integrations**. The connection control shows which PC is available.

Voice cloning and narration with custom voices require compatible **Voice Create** and **Audio Synthesize** models. Available languages, timings and voice controls depend on your selections. Use reference recordings with permission and identify synthetic audio when sharing it.

## Storage and access

Voices, projects and generated audio belong to your PC workspace under `%APPDATA%/OmniVoice`. Browser transcript history belongs to this browser profile and PC workspace. Export important transcripts before clearing browser data. Reconnecting to the same workspace can restore in-progress editing. Signing out ends the session and clears its in-memory drafts.

A cloud model receives the input needed for its task. Choose a local model to keep inference on your PC. Optional diagnostics and usage reporting are off until enabled. Browser access requires a compatible running VoiceStudio desktop version; the older publicly distributed Windows 0.5.9 package does not provide the browser workspace.

## License & support

VoiceStudio for Nimi is adapted from the open-source [VoiceStudio](https://github.com/debpalash/VoiceStudio) project and distributed under **AGPL-3.0-only**. For help or bug reports, open an issue at [github.com/nimiplatform/VoiceStudio/issues](https://github.com/nimiplatform/VoiceStudio/issues) with the task, input format, and error message; do not include private recordings or credentials.
