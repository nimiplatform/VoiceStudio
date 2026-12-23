# VoiceStudio 0.5.13 for Nimi

- Fixed a missing configuration file that stopped VoiceStudio from starting on Windows. Update through Nimi Home and reopen VoiceStudio. Your projects and voice library stay in place.

# VoiceStudio 0.5.12 for Nimi

- Media requests started before a workspace is available cannot carry over to the next account. Media from an expired session stops loading.

# VoiceStudio 0.5.11 for Nimi

- Choose models for transcription, dictation and voice tools in Nimi Center.
- Refresh engine status when a selection changes.
- Connect the Web client to the same Nimi account and PC workspace.

# VoiceStudio 0.5.9 for Nimi

Windows x86_64 edition using published Nimi SDK 0.21 and Kit/native 0.19.3.

- Create and reuse voice profiles, transcribe audio, dub video and produce audiobooks through Nimi-managed AI resources.
- Preserve complete voice descriptions and saved instructions across creation and restoration.
- Prepare canonical audio for separation while preserving source media and original timing.
- Retain existing voices, projects and recordings in VoiceStudio's business storage.
- Supply the portable release notes required for Registry admission. Version 0.5.8 remains immutable; it lacked this information field.

Windows typechecks, 542 Electron tests, 563 business tests, the installed-scheme protocol regression and 30 native bridge tests passed before this metadata correction. Fresh packaged business/Catalog acceptance is pending; earlier development acceptance is documented separately in README.md. macOS/Linux are not declared release targets. Retired Qwen voice-design models are not a supported creation path; existing voice assets are retained.
