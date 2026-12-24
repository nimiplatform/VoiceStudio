> **Independent Nimi adaptation** of [debpalash/VoiceStudio](https://github.com/debpalash/VoiceStudio)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# VoiceStudio for Nimi

This edition adapts the [VoiceStudio](https://github.com/debpalash/VoiceStudio) Electron product to Nimi. Clone and design voices, make stories and audiobooks, transcribe recordings, and dub video while retaining the original editing and media workflows.

Choose models from the Nimi button at the window edge. VoiceStudio manages the recording, reference voice, project timeline, mix and export. See [the first steps](NIMI_APP.md).

## Development

Use Node 24.24.0 or later in the 24.x series and pnpm 10.34.9. The workspace installs published Nimi packages and Electron 45.8.2. Prepare the business worker before launching the app.

```powershell
pnpm install --frozen-lockfile
pnpm run setup:business
pnpm exec nimi-app check
pnpm exec nimi-app dev --shell electron
```

Install uv and the Rust toolchain for the business worker and native helper. The Python environment uses `backend/business/uv.lock`. Model inference runs through Nimi Runtime. Keep the desktop app open and grant workspace access in Home for `pnpm dev:web` and `pnpm dev:mobile`.

Run `pnpm test:app` for the Electron, protocol, Python and Rust tests. Use `pnpm build:electron:production` for the Windows production package or `pnpm build:web:release` for the browser client. The original standalone instructions are in [README.upstream.md](README.upstream.md).

The Windows production build starts the packaged business worker in a temporary profile. It checks that the worker requires authentication, reports the release version, and shuts down when the host disconnects. This check runs without models or access to your projects.

## Model choices

Select a speech model for narration and a voice creation model to design a voice or use a reference recording. Each voice model determines whether a transcript is required and which reference formats it accepts. A dubbing batch only needs source separation when you keep the background audio. Use recordings you have permission to process.

## Data and privacy

Existing SQLite data, voice recordings and outputs remain in the App data directory (`%APPDATA%/OmniVoice` by default). Packaged Electron browser state uses `%APPDATA%/OmniVoice/electron-profile`. Development uses Desktop's supervised profile. Story/audiobook projects can be exported and imported as `.voicestudio.json`. Those files reference voices and audio in the App library; they do not embed the media or transfer Nimi credentials. No automatic developer-profile migration or user-data deletion is performed.

Analytics remains opt-in. AI routing follows the user's Nimi configuration, so local-only behavior depends on that choice. Synthesized WAVs pass through `mark_synthetic` and carry file metadata identifying synthetic content. Neural AudioSeal marking is not applied by this integration. Metadata can be removed by external re-encoding.

## Support

Keep the data directory intact when troubleshooting. Include the app version, the action that failed and the message shown in the app in a report. Omit access credentials and private audio.

## License and upstream

This fork retains the original AGPL-3.0 license, notices and contributor attribution. Adaptation began at upstream baseline `4e55180f700e2ce1b39195ec7377b9b3da8e20b2`.
