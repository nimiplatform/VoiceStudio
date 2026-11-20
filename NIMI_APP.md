# VoiceStudio

Create speech and voices, transcribe recordings, dub video and prepare audiobooks in one audio workspace.

## Start working

Open VoiceStudio from Nimi Home and keep Nimi running. Choose the audio task, configure its Nimi resources in **Settings → Models** and provide the required text, recording or video. Voice creation and conversion may require reference audio; use material you have permission to use. Voice cloning, story/audiobook narration and dubbing synthesis require a matching Nimi **Voice Create** and **Audio Synthesize** model family; mismatched model families fail with `ai-voice-target-model-mismatch`.

Preview the result before exporting. Check names, pronunciation, transcription text and timing yourself. Model and service support varies by task; an available model is not a promise that every voice control or format is supported.

## Use the browser

Keep VoiceStudio open on your PC. Open its configured HTTPS Web entry (`https://voicestudio.nimi.xyz` once admitted in Nimi Apps, or an approved local HTTPS test origin), sign in through Nimi and connect to your primary Runtime. Confirm the source in PC Home, then allow the VoiceStudio PC workspace (`voicestudio.workspace.v2`) in **Home → Integrations**. This permission lets the browser read the PC library; write permission also lets it edit those voices, projects and Jobs and run their audio workflows.

Browser access requires a VoiceStudio PC build that provides `voicestudio.workspace.v2` (`integration.provide` and `integration.consume`). The earlier Windows Catalog **0.5.9** release only declared `runtime.consume` and cannot serve the browser companion until a newer PC release is installed.

The browser uses the PC App's saved AI choices. Change them in **VoiceStudio on the PC → Settings → Models**. Browser sign-in does not copy or replace them. Imported and generated business files remain in the PC workspace; downloads go to the device running the browser. Browser drafts and transcript history remain in this browser and are kept separate for each account and PC. They do not automatically appear in the native App.

Leave the PC App running while processing or reading results. After a disconnect, inspect the existing Job or result before deciding to start new work; reconnecting does not repeat a generation. Browser transfers currently support up to 512 MiB per request or result. Native global shortcuts, PC file locations, system permissions, automatic diagnostic reporting and media-tool installation stay in the PC App. Microphone capture and downloads use this browser's permissions. A download starting is not confirmation that the browser has saved it.

## Android test build

Android is currently available only as a local test build. It keeps processing and original files on the PC, uses the system browser for Nimi sign-in, and offers the system Save dialog for exports, including local Downloads. The device needs enough space for a temporary copy and the saved file; a failed save keeps the PC original.

Opening Android's file picker may disconnect Runtime. Your selection stays with the current account; reconnect the original PC, reopen the original input if needed, and explicitly continue with the selected file. Nothing is automatically uploaded or repeated. Its source needs its own PC Home approval; browser approval does not carry over. Android drafts and transcription history are separate from the Web and PC clients. Local emulator testing has exercised account connection, file selection, transcription, playback, explicit reconnection and system Save. Microphone capture and other mobile audio workflows still await verification. It is not a public Android release.

## Data and conditions

The App retains its projects and output files in its local workspace. AI processing follows your selected Nimi Local or Cloud resources. Cloud processing sends the input needed for that task to the selected service; local storage does not imply that inference is local.

Generated voices are synthetic. Use them with appropriate consent and make their synthetic origin clear when sharing them. Keep original recordings and export important finished work before changing workspaces or removing local data.

For help, contact the App provider with the task, input format and error message; do not include private recordings or credentials.
