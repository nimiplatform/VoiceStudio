## Bilingual storefront & `@nimiplatform/app-tools@0.16.0-rc.12` candidate (2026-11-21)

- **App Tools & workflow baseline**: Upgraded `@nimiplatform/app-tools` from `^0.16.0-rc.10` to `^0.16.0-rc.12` (retaining published `@nimiplatform/sdk@^0.24.0-rc.10`, `@nimiplatform/kit@^0.24.0-rc.16`, `@nimiplatform/nimi-coding@0.7.0`, `electron@^45.4.1`, and `pnpm-lock.yaml` with zero local overrides). `pnpm exec nimi-app sync` updated `.github/workflows/nimi-app-release.yml` to upload `*-storefront-media.zip` on aggregate/release jobs.
- **Bilingual storefront (`nimi.app.yaml`, `NIMI_APP.md`, `NIMI_APP.zh.md`, `assets/storefront/*.webp`)**: Declared `category: audio-music`, `default_locale: en`, `homepage_url`, `support_url`, localized `en`/`zh` display copy, 5 tags and 4 highlights per locale, and 10 localized `1600×900` static WebP screenshots (`cover` + 4 gallery views: `speech-studio`, `audiobook`, `transcribe`, `dubbing`) captured from the real VoiceStudio renderer and Python business worker using isolated fictional workspaces (no personal account, paths, or human voiceprints). Added `NIMI_APP.zh.md` and `nimi.app.yaml` to `tests/test_no_hardcoded_cjk.py` allowlist and pinned `NIMI_APP*.md` to LF in `.gitattributes`.
- **Nimi Home Developer Mode preview**: Verified live in source Nimi Home (`127.0.0.1:9333`) in both `zh` and `en`: localized summary, category (`音频与音乐` / `Audio & Music`), 5 tags, 4 highlights, 4 localized gallery screenshots (`brokenImages: 0`) with captions, full Markdown introductions, AI capability pills, and Stop/Refresh actions all rendered cleanly.
- **Release authorization boundary**: Version remains `0.5.9` (already published and immutable on GitHub/Registry without storefront); no version bump, Git tag, GitHub Release, Registry PR, or Hosted Web publication was executed in this round. Releasing this storefront requires owner authorization to bump to a post-`0.5.9` version, push to `origin/nimi`, tag `v<next>`, and submit a Registry admission PR.

## Upstream sync, published Nimi RC10/RC16 upgrade & hosted Web candidate (2026-11-21)

- **Upstream baseline merged**: 3-way merged [debpalash/VoiceStudio](https://github.com/debpalash/VoiceStudio) `main` commit `1ceb6d73285d8cf984156d0cf6fb42ff5e4ea6a2` into fork branch `nimi` (from pre-sync fork HEAD `7a51d5f52c38e8fd825079725617e855fa284e41`, common ancestor `6286943be5a49bf35488cf4c8044e4a3cb93802f`), preserving full Git ancestry (`git merge-base --is-ancestor 1ceb6d73285d8cf984156d0cf6fb42ff5e4ea6a2 HEAD`) and pre-existing uncommitted Nimi Web/Android work. Root `LICENSE` (`AGPL-3.0-only` with `LICENSE -text` in `.gitattributes`), `LICENSE-NOTICE.md`, `electron/T3CODE-LICENSE.txt`, and `licenses/nimi-app-template.txt` remain intact; no model weights are bundled.
- **Published Nimi dependency matrix**: Upgraded from local `.tgz` overrides to published npm packages `@nimiplatform/app-tools@0.16.0-rc.10`, `@nimiplatform/sdk@0.24.0-rc.10`, `@nimiplatform/kit@0.24.0-rc.16` (native `@nimiplatform/kit-protected-local-win32-x64@0.24.0-rc.16`), `@nimiplatform/nimi-coding@0.7.0`, and `electron@45.4.1` with zero `.tgz`/`file:` overrides in `pnpm-workspace.yaml` or `pnpm-lock.yaml`.
- **Retained Nimi fork boundaries**: Nimi Home/Runtime owns account session, `AIConfig` (`#/settings/models`), and model execution (`electron/src/main/nimi-jobs.ts`, `backend/nimi_main.py`, `backend/business/`), omitting upstream standalone local Python/uv/PyTorch installer IPCs and VoiceStudio Cloud account UI (`web-auth-gate.tsx` removed). Alembic merge migration `0019_merge_upstream_and_nimi` unifies upstream `0018_profile_avatar_crop` and Nimi `0012_nimi_voice_assets` without resetting `%APPDATA%/OmniVoice/omnivoice.db`.
- **Hosted Web release candidate (local candidate, not yet deployed)**: Configured `public_slug: voicestudio` in `nimi.app.yaml`, `.github/workflows/nimi-web-release.yml`, and `build:web:release`. Relocated `workspace.html`, `voicestudio-worker.js`, `aec-worklet.js`, and `early-error-capture.js` under `/_releases/<version>/` so Service Worker scope `/_releases/<version>/` works on headerless static hosting. Candidate `.nimi/local/web-candidates/nimi-web-0.5.9.zip` (`19,843,400` bytes, SHA-256 `59619210a584a9f3062312d14e6763a1e5ae002423e74a8828fd2241e81a9a1b`) passed Registry `verifyHostedBundle` (`https://voicestudio.nimi.xyz`, `nimiplatform.voicestudio.web`) and headerless static HTTP server verification across all 13 entry/worker/asset routes.
- **PC version dependency for Web**: The currently published Windows Catalog `0.5.9` package only declares `app_access: ["runtime.consume"]` and does **not** expose `voicestudio.workspace.v2` (`integration.provide`, `integration.consume`). Ordinary users require a **post-`0.5.9` PC release** before `https://voicestudio.nimi.xyz` is opened publicly.
- **Engineering checks & Windows `x86_64` production pack**: Passed `pnpm install --frozen-lockfile`, `nimi-app sync`, `nimi-app check`, `nimi-app check --production`, `nimicoding sync --check`, `nimicoding doctor`, and full `nimi-app test` (`typecheck`, 22-locale parity, `494` main/renderer + `92` shared Vitest files, Electron protocol test, `369` offline Python business/mechanical tests + `114` scrub tests, `39` Rust `voicestudio-desktop-bridge` tests). Windows `x86_64` production artifact `dist/nimi-app/nimiplatform.voicestudio-0.5.9-windows-x86_64.nimiapp` (`1,064,762,381` bytes, SHA-256 `eef0a9b2a85f6c1bd0bd70a6cccc92ce98eea9f36d0200eab0927d8f7a0b51d5`; `app-info.json` SHA-256 `a998385d72a2c32c34afc815daa64305b6db3231b07503e43470779d4c3e0ad6`; `target.json` SHA-256 `0ee41d95521c89b4a602cdab950fbb0ffae269a774d863b96dbec9788c545785`) built and packed cleanly.
- **Actual PC & Web acceptance (2026-11-21)**:
  - **PC (`dev-project-XY2e_HAyrWZDFGJwVeAkMKgu`, CDP `58485`)**: Alembic `0012 -> 0019` preserved existing profile `7b04a469` (`Windows验收·温暖旁白`) and history `f69e0317e917.wav`. Saved synthetic voice profile `367af114` (`合成测试旁白`) from synthetic `catalog-0.5.9-cloud.wav` (no human voiceprints), completed Whisper transcription `1795203538626`, verified upstream `#3422` Audiobook `[emotion:]` toolbar insertion, and completed Dubbing HTDemucs separation + Whisper transcription + Gemma 4 26B Spanish translation saved as project `968f2c31` (`Upstream Sync Dubbing`). Repaired `nimi-jobs.ts` so local `input.audio` `voice.create` loadouts work when `referenceAudioInput` is omitted; under the machine's current cross-family on-device pair (`Fish Audio Drama 3 Small` `voice.create` + `VoxCPM2` `audio.synthesize`), synthesis after voice creation honestly reports `ai-voice-target-model-mismatch`.
  - **Web (`https://127.0.0.1:4488/`, Nimi OAuth as `Halliday`)**: Connected to `voicestudio.workspace.v2`, read back PC voices `7b04a469` & `367af114` and history `f69e0317e917.wav`, played `f69e0317e917.wav` to natural `5.44s` completion without media error, downloaded `voicestudio-f69e0317e917.wav` (`261,286` bytes, SHA-256 `6452d7b0b757d3bddaba22539a96f661fa44768b9e84a10b77a3467ab62993be`, matching PC output byte-for-byte), opened PC Dubbing project `968f2c31`, edited and saved the Spanish segment (`PUT /api/projects/968f2c31` -> HTTP `200`, verified in PC SQLite), exported `voicestudio-9b9673be-9ecc-49f7-a303-762a45ec7178-original-srt.srt` (`112` bytes, SHA-256 `f44eb5a8ddb2e94233a6767a63221bf49056190b71fa770d8031d89778272da6`), and verified **Disconnect → Connect** restored the edited project and voices with zero AI re-inference. Repaired `diagnostic-reports.ts` / `diagnostic-consent.tsx` so `isWebWorkspace` no longer polls PC-only `/api/settings/diagnostics` (`0` `503` responses, `0` `PROVIDER_FAILED` alerts on reload).
  - **NOT-VERIFIED**: macOS/Linux builds and runtime, matched-family TTS synthesis render under a paired `voice.create` + `audio.synthesize` model configuration in this session, public `https://voicestudio.nimi.xyz` deployment/admission, and installed post-`0.5.9` Catalog upgrade.

### Historical development & integration notes (prior stages)

Current development dependencies use the complete frozen integration set: SDK **0.24.0-rc.2**, Kit **0.24.0-rc.4** / native **0.24.0-rc.1**, App Tools **0.16.0-rc.2**, Nimi Coding **0.7.0**, and Electron **45.3.2**. The original RC2 archives remain under `.nimi/local/integration-20261113-rc.2/`; explicit workspace overrides and the root lockfile select the current combination, including the later RC4 Kit delivery. They match the source/local Nimi integration baseline `42d686cbf` and Home `0.2.5-rc.11`. This is local development, not a registry release. App version **0.5.9**, existing data, registration and published releases are unchanged.
The complete `integration-20261114-android-http-rc.4` set is retained in `.nimi/local/`; only the Kit override changes to rc.4, while the declaration stays `^0.24.0-rc.1` as supported by App Tools. SDK, App Tools and Windows native bytes remain the previous frozen versions. This consumes the shared Android HTTP connection fix; no App retry loop or TLS bypass was added. Frozen offline install, typecheck, App Tools check, mobile build/sync and Android assembly passed. The original registration was normally stopped in Home and resumed. Existing AI/media acceptance remains recorded below. The rc.4 candidate passed the coordinated emulator reread: normal official login restored the original 08:54:39 record and en choice, then approximately 90 seconds of natural idle followed by the first explicit Disconnect → Connect returned to `#/transcriptions` with that same record. The former first-connect network failure did not recur in this check, and no ASR was resubmitted.


## Web companion (2026-11-14)

The browser uses the same VoiceStudio editors, voices, projects, generation history, transcription, dubbing, batch and book workflows. Official Kit Web sign-in connects to the primary Runtime. The public `voicestudio.workspace.v2` Integration reaches the existing Desktop-supervised VoiceStudio business worker; the PC App still owns media processing, model calls, original files and Jobs. The browser does not receive Host credentials, invoke a private bridge or forward arbitrary Runtime methods. The same-package generated Web carrier in Jev's `reference-integration-web` supplied the public bootstrap baseline; the existing upstream/Windows acceptance below remains scoped to its original package versions and journeys.

Start the existing PC registration using `pnpm exec nimi-app dev --list-registrations`, then `pnpm dev -- --resume <current-selector> --cdp-port 58485`. Do not replace it with a new registration. With browser-trusted certificate paths in `NIMI_WEB_TLS_KEY` and `NIMI_WEB_TLS_CERT`, run `pnpm run dev:web`. Its declared local source is **https://127.0.0.1:4488/**, client **nimiplatform.voicestudio.web.dev**, with the same exact callback. Source admission, official account login, first PC Home confirmation and Home Integration permission remain real prerequisites. The local Realm selection is explicit. `NIMI_DEV_REALM=local pnpm run build:web` builds this local source; it is not production hosting or publication.

The declared development Host source directory is now `electron/src`, which contains the actual main/preload/shared sources. The former `electron` root also watched nested Vite/test/TypeScript caches and caused observed Host rebuilds from cache writes. After a formal Home stop and resume of the same registration, the actual test-cache write path left the Host PID unchanged and produced no rebuild. No App Tools archive or shared supervisor implementation was changed.

Granting the PC workspace Integration exposes that PC's existing library and, with write permission, permits edits and workflow execution. AI uses the **PC App's saved Nimi configuration**; browser sign-in neither replaces that configuration nor migrates native project/profile data. The Web settings page explains this ownership. Native file locations, system permissions, media-tool installation and global shortcuts remain managed on the PC; ordinary browser microphone capture and browser downloads use the browser's permissions.

Requests use an explicit current business-route allowlist and caller-bound transfer/request/socket IDs. Bodies and responses are bounded to **512 MiB**, uploaded in **64 KiB** chunks and read in **128 KiB** chunks. Dictation batches retain individual PCM/AEC frame boundaries. The original task status, cancellation and result formats remain in the worker. Interrupted deliveries never automatically resubmit writes; existing persisted Jobs are read through the original workflow. A request unknown after a PC Host restart is not treated as completed or replayed. Temporary transport records are scoped to that Host; original business Jobs and files remain in their normal stores.

Each connected browser workspace is a separate document with a single captured public App scope. Losing that scope closes its request channel; a new connection receives a new document. The service worker routes only requests from the actual workspace document and does not intercept official identity/SDP coordination. It does not accept URL caller IDs or credentials; direct download navigations without a verified initiating document are rejected. Exports explicitly fetch the original bytes before handing a Blob to the browser. A browser download handoff does not prove a file was saved, so it does not invent a native destination or successful export-history record.

Browser business drafts, transcript history and IndexedDB projects use a namespace derived from the Runtime-verified consumer and exact PC target. The namespace is a data-partition label, not authorization; server-side object access still checks `consumerRef`. Native keys stay unchanged. Browser preferences and drafts do not migrate into the native Host profile. Browser/account/PC changes never automatically replay an old generation.

Engineering checks and actual product acceptance are separate. Current checks cover frozen installation, App Tools check, native/Web build, Electron type checking, all 21 locale catalogs, the actual Electron GET/POST protocol regression, public-provider HTTP transfer/cancellation boundaries, and browser storage/session isolation. Original native UI inspection confirmed the existing saved voice/history and all five ready PC model selections. Official Chrome sign-in and the first Home source confirmation passed for Halliday at the declared 4488 origin. Home subsequently confirmed the final v2 provider available and saved all 11 operations for the Web consumer. The actual public `inspect` reached the ready PC worker. Chrome initially rejected `/voicestudio-worker.js` because the provided localhost/127.0.0.1 certificate was untrusted. After the user explicitly approved importing that exact certificate into CurrentUser Root, the coordinator established a trusted chain without bypassing TLS. A normal retry loaded the real workspace and the original PC library. Android, cross-device networking, human microphone capture, full long-book and batch production, installation and public release are **NOT-VERIFIED for this Web iteration**.

### Actual Web acceptance

At the declared Chrome HTTPS source, the v2 workspace read the existing **Windows验收·温暖旁白** voice and the original **Windows voice acceptance. A quiet morning brings a new story.** history item. No new voice or synthesis was created, and the PC data and models were preserved.

One approved synthetic file, `catalog-0.5.9-cloud.wav` (**6.88 seconds**), was uploaded through the real transcription UI with **English** selected. The existing PC Whisper route completed the new record at **2026-11-14 13:17:27**: “A quiet morning brings a new story, and every voice deserves to be heard.” The model text was not edited. Requested input language `en` remained distinct from the unreported detected language, exported as `unknown`. Input playback reached `ended` with no media error.

The original PC take `f69e0317e917.wav` also played to its actual **5.44-second** end through the public Integration/SW media path, with no decoding error. Its browser **Save As** wrote **261,286 bytes**, PCM16, **24 kHz mono**. SHA-256 `6452d7b0b757d3bddaba22539a96f661fa44768b9e84a10b77a3467ab62993be` matches the original PC output exactly. The actual browser download is retained as `.nimi/local/exports/web-20261114-retained-take.wav`. The new transcript export was actually written to Downloads and copied to `.nimi/local/exports/web-20261114-whisper-transcript.txt`: **106 bytes**, SHA-256 `16953232110c4599e59a8ef8f7d73220e0e5ee3b1231669fff3e42b82cc7b3b3`. The browser automation's download waiter missed the iframe event; the real files and their contents were checked independently, so this tool limitation was not treated as an export failure.

Using the official account control, **Disconnect** removed the old workspace document. **Connect** created a new document and restored the same transcript, original timestamp and English preference from the account/PC namespace, without another AI request. The existing PC voice/history remained accessible. At **412 × 915**, both the outer document and workspace iframe had `scrollWidth=412`; navigation, transcript and export controls were visible. The default browser viewport was restored. The captured native, desktop Web and narrow Web screens support this bounded UI review; they do not establish full accessibility compliance or Android device behavior.

The Web reconnect review also exposed an App-owned resource leak: after the old browser scope ended, its events socket could remain in the PC provider and consume the 16-socket allowance. The Host now expires only sockets with no successful caller read/send for 60 seconds, checked every 15 seconds. Active pages from the same consumer remain independent; background worker messages alone do not keep an abandoned subscription alive. Closing these transient sockets does not delete persistent Jobs or project data, and the v2 descriptor/schema is unchanged. A real local TCP/WebSocket regression fails with the original no-expiry behavior and passes after the repair, alongside the five HTTP ownership/range/cancellation regressions and Electron type checking. This is transport regression evidence, separate from the completed real Web ASR above.

Real AI cancellation, interrupted active-Job recovery, human microphone capture, new TTS/voice creation, complete batch/long-book runs, different accounts, cross-device networking and Android remain **NOT-VERIFIED in this Web iteration**. Earlier native/installed evidence below retains its own scope. The successful reconnect here covers saved completed data, not an interrupted generation.

The first native provider registration retained its initial `v1` descriptor. After the final batched-dictation/upload-release contract changed, Runtime correctly refused re-registration with public reason metadata `INTEGRATION_PROVIDER_CONTRACT_CHANGED`. The App now uses the explicit **`voicestudio.workspace.v2`** contract; the old ungranted provider row is historical and has no compatibility path. App registration, voice/project data and model settings were not replaced. The initial native session unavailable state was separate: a normal Nimi settings read restored the five real selections before the schema rejection was diagnosed. Provider registration/poll errors now use the existing scrubbed main-process journal, preserving the public owner reason metadata. The App uses Kit's existing Host bootstrap and on-session-ready callback; individual business tasks still prepare their session explicitly.

### Android local candidate

VoiceStudio now follows the existing MPT/Jev Capacitor **8.6.0** Android container. `createMobileNimiAppSession` uses the formal Kit native identity adapter and direct Runtime carrier; Android has no worker or model execution owner. The Web and Android mounts share `remote-workspace.tsx`, the same scope-bound iframe, fixed business Integration and account/PC storage isolation. Capacitor handles service-worker asset requests explicitly. The native bridge is limited to the main frame and used for official identity coordination and bounded local file delivery. Exports use an App-owned **Storage Access Framework Save** plugin: 64 KiB chunks reach private cache, then the system destination receives the complete file on a background thread. Completion is reported only after closing the destination stream and verifying its byte count. The 512 MiB transfer limit remains. Integer/Long offsets are validated without coercion. Share is no longer the export path. The package requests Internet and microphone/audio permissions, disables backup and bridge payload logging, and admits the private callback only in its debug manifest. Cleartext debug coordination is limited to loopback.

Android's system picker can end the current Runtime scope. The hidden input and selected File now live under Kit's identity lifetime, outside that scope's document. Reconnect the same PC and explicitly continue with the selected file once the original input is ready. A different PC/account cannot receive it, and an uncertain delivery is not replayed. Each fresh document owns its fresh input handler and captured SDK scope. The original feature owners retain batch selections, conversion/reference drafts, profile form fields and dubbing inputs as UI drafts; saved projects and Jobs remain on the PC. The 17 existing file inputs use this path; the actual transcription picker and Save results are recorded below.

The local source is `nimiplatform.voicestudio.android.dev`, package `ai.nimi.apps.voicestudio.dev`, origin `ai.nimi.apps.voicestudio.dev:/`, callback `ai.nimi.apps.voicestudio.dev:/oauth/callback`. It requires independent Registry admission and Home source/Integration grants; Web permission is not Android permission. The debug certificate SHA-256 is `756e56a08527a94e830921233bc80f31121fd0fe57dccef1535e27e9eb0a6585`. Official HTTPS App Links, signing and distribution are not configured; selecting official Realm fails explicitly instead of falling back to the local scheme.

Use the repository's `pnpm run sync:android` with `NIMI_DEV_REALM=local`, JDK 21 and the Android SDK, then `android/gradlew.bat assembleDebug --no-daemon`. The project uses min API **31**, compile API **37**, target API **36**, and reads version **0.5.9** from `frontend/package.json`. `pnpm run dev:mobile` is the explicit local device launch command; build does not launch or install a device.

Current v2 candidate `.nimi/local/android-candidates/voicestudio-0.5.9-integration-kit-rc4-20261114-180350-debug.apk` is **16,949,962 bytes**, SHA-256 `955aa6f3c0c124536c1ac852c3bf16a935c4f7c3677ad59d2e198cd0f0c8a995`. All earlier candidates remain preserved. The SAF/picker repair passed type checking, all 21 locale catalog checks, the full **146-file / 555-test** Electron suite, mobile/Web build, App Tools check, frozen offline install and Gradle assembly. The later real TXT failure was traced to `text/plain;charset=utf-8` being rejected as a pure MIME type. The native boundary now supplies the validated MIME essence to SAF while preserving the original UTF-8 file bytes; its regression and integer checks passed **3 Java tests**, plus **24 affected renderer tests**, typecheck, locale checks, mobile build/sync and assembly. The candidate also deduplicates i18next/react-i18next across the existing frontend/Electron packages: their different TypeScript peers had produced separate instances and a raw `common.showing_of` label despite the translation being present. Earlier checks retain their actual scope.

### Actual Android acceptance, coordinated on the emulator

The official Android account return, Home source confirmation and all 11 v2 Integration grants passed. The original PC voice and take were read. Empty initial Android transcription history and Auto language were expected: this client has its own account/PC namespace, separate from Web and the unchanged native history.

The actual system file picker returned the synthetic 6.88-second WAV into the identity-owned selection. Backgrounding ended the old Runtime scope; foregrounding created a new connection without sending the file automatically. Explicit **Continue** ran one existing Whisper transcription, completing at **2026-11-14 08:54:39 UTC** (16:54:39 Asia/Shanghai). History showed one 6.9-second item with the unchanged sentence above and chosen input language **en**. Detected language was not displayed in this UI. Source playback ended at 6.88 seconds without a media error. Official Disconnect removed the iframe. The first reconnect returned `NIMI_MOBILE_NETWORK_UNAVAILABLE / Realm connection failed` despite the observed reverse/Realm listeners; a second explicit Connect succeeded and restored the same record/language without another transcription. That first connection failure remains unassigned; this is not a claim of seamless reconnect.

The original TXT Export exposed the MIME defect above before opening system Save. After installing the repaired candidate over the existing data, the same record exported through actual Android ACTION_CREATE_DOCUMENT into Downloads as `transcriptions_2026-11-14.txt`, **109 bytes**. The pulled UTF-8 file retains the original sentence, timestamp and `unknown` detected-language marker; SHA-256 is `aacf3e4f6af5d9323643c695bf6d23a57cbaf4b5b5d9bb8cf67e32fcd7b1fcba`. The identity shell displayed the real Saved result. The file and device screenshots remain in `.nimi/local/ui-audit/2026-11-14-android/`. Returning from Save created a fresh scope and initially returned to Home; revisiting Transcribe showed the same record without another AI call. The final candidate now records navigation from the existing router’s `onResolved` event because TanStack pushState does not fire hashchange, retaining only the UI route for the same identity/PC. The final route candidate then passed the real device reread: the same 08:54:39 record and en choice remained, the remote Input-language wording was correct, and a second actual SAF Save wrote `transcriptions_2026-11-14 (1).txt` (109 bytes) while keeping the first file. The fresh scope returned to `#/transcriptions` with the same result, without going to Home or submitting another AI call. `03-save-restored-transcription-page.png` records that final screen.

Actual narrow-screen review also led to a collapsed-by-default transcription history, complete compact Nimi label, corrected mobile/home wording and explicit Home → Integrations permission guidance. Android microphone capture, rotation, active-Job interruption/recovery, other speech workflows and cross-device networking remain **NOT-VERIFIED**.

The remote shell has safe-area padding, a compact account menu, narrow-screen navigation, an expandable voice library and stacked settings. Critical sidebar actions have 44-pixel touch targets. The actual device results above cover only the named paths; the desktop Web results are a separate journey.

[App introduction and usage](NIMI_APP.md)

# VoiceStudio for Nimi

VoiceStudio 0.5.9 adapts the existing [VoiceStudio](https://github.com/debpalash/VoiceStudio) Electron product to Nimi. Clone and design voices, make stories and audiobooks, transcribe recordings, and dub video while retaining the original editing and media workflows.

Nimi supplies the platform account, App Access, AI configuration and all model inference. VoiceStudio keeps its business orchestration, audio editing, media processing, voice library and project state. There is no separate VoiceStudio account. Choose models in **Settings → Nimi**; no automatic cloud fallback or App-managed model installation is used.

## Dashscope endpoint regression (2026-10-15, development)

The workspace-header review fix has now passed a fresh real App regression.
After the shared Runtime was released, Nimi pulled `3de016ae4` with autostash
and rebase without conflicts; `e35db098d` became `ef91a3ca6` with an identical
patch. The rebuilt source Runtime reports that revision and retains the
pre-existing unrelated worktree changes. Through the existing supervised
VoiceStudio registration and its own CDP, the Beijing workspace connection
completed new `qwen-audio-3.0-tts-plus` voice creation
`01M4XZ453S6YDRJJ5Q065GZ2QP` and synthesis `01M4XZ4AQRDC8VZ1MZAJCV2KY3`.
Both Jobs captured the workspace endpoint; the new 5.04-second audio played
to the end without a decoding error. MoneyPrinterTurbo also passed Qwen3 TTS
with the explicit workspace header in the same run. This supersedes the earlier
NOT-VERIFIED status for the new header's Beijing live regression, without
claiming Singapore or installed-release verification. Temporary development
endpoint and dependency changes were restored, and the App closed normally.
No new product code, version publication or Registry/Catalog acceptance was
performed in this follow-up.

Nimi checkpoint `604adac4a` materializes Qwen/Qwen3 HTTP TTS on the documented
regional origin while preserving the captured workspace route for Qwen Audio
3.0, transcription and voice creation. Through VoiceStudio's existing supervised
development registration and its own CDP, the same Beijing workspace connection
completed new `qwen-audio-3.0-tts-plus` voice creation
(`01M4XW3N2K21VJRSV689MC077Y`) and synthesis
(`01M4XW3T9FCH6Z5PRWBFQNHRJC`). The 6.16-second audio played to the end without
a decoding error. The original 24 kHz `catalog-0.5.9-cloud.wav` also completed
`qwen-audio-3.0-asr-flash-streaming` Job `01M4XW6QXPNHMZMD5F4B9F1DCH`, retaining
the full sentence and 14 real word timings. All three Jobs captured the workspace
endpoint. No App inference bypass or model fallback was added.

Runtime `remoteexecution` and `nimillm` package tests and canonical authority
checks pass. The existing complete local SDK 0.21.0, Kit/native 0.21.0 and App
Tools 0.13.1 tarballs matched the source supervisor; original dependency files
and the temporary development endpoint were restored afterward. The running
Runtime also included pre-existing unrelated worktree changes. These results
cover the actual Beijing development paths; Singapore live calls and a repaired
installed release remain NOT-VERIFIED. No new version or Registry/Catalog run
was performed.

## Dashscope transcription repair (2026-10-15, development)

The original `catalog-0.5.9-cloud.wav` reproduced the finite ASR failure through
VoiceStudio 0.5.9's supervised development renderer. The provider finalized an
empty 0–710 ms segment, then returned the complete sentence with word timings
and `task-finished`. Runtime had rejected that first segment and discarded the
later speech. The repair consumes bounded empty segments without inventing text
or `no_speech`; contradictory results, missing completion and an empty total
transcript still fail. The original 24 kHz WAV needs no resampling.

Job `01M4XSS9AB5QXJV63F8X34Q76M` now completes with “A quiet morning brings a
new story, and every voice deserves to be heard.” and 14 actual word timings
(1.64–6.88 s). The App displays and retains the transcript. Runtime adapter
regressions fail before the repair and pass after it; the full `nimillm` package
tests pass. Temporary raw-response diagnostics were removed.

The Runtime repair checkpoint is `b2368a2d8` in the Nimi repository.
This used the existing development registration and complete local SDK 0.21.0,
Kit/native 0.21.0 and App Tools 0.13.1 tarballs to match the source supervisor;
the original dependency declarations and lockfile were restored afterward.
Runtime was built from the current Nimi worktree, including its pre-existing
uncommitted work; the task's product fix changes only the finite ASR adapter.
This is independent of release, Registry and Catalog acceptance. No version was
published, and the repaired path in the installed release remains NOT-VERIFIED.

## Development

The current package combination uses published App Tools 0.12.0, SDK 0.21.0, Kit/native 0.19.3 and Nimi Coding 0.6.5 with Electron 44. Kit 0.19 selects the formal Nimi Beta service; the earlier 0.18.1 source-development acceptance below remains historical. Kit/native 0.19.3 is published by its formal tag workflow; the installed Windows binding loads successfully. The lockfile pins registry resolutions, so this checkout no longer needs external Nimi tarballs. The accepted installed 0.5.4 artifact remains historical evidence for `dev-ecd93c916-voicestudio` (App Tools 0.7.0, SDK 0.14.0, Kit/native 0.10.0); it does not verify this new package combination. This checkout uses Node 24 and pnpm 10.34.5.

```powershell
pnpm install --frozen-lockfile
pnpm run setup:business
pnpm exec nimi-app sync
pnpm exec nimi-app check
pnpm exec nimi-app dev --shell electron
```

Development also requires `uv` and a Rust toolchain for the native helper. Desktop and Runtime must be running. Use the exact supervised App CDP URL printed by app-tools. Opening the Vite URL alone does not establish a Nimi session. Use this supervised development path for ordinary changes. Rebuild/install only for changes to frozen resources, production protocols, installation/upgrades or installed data retention. Stop the supervised App before running engineering tests: source fixtures created by tests can trigger a Host rebuild.

The independent Python 3.12.14 environment uses `backend/business/uv.lock`; it contains deterministic business/media dependencies, not Torch or model engines. Setup is explicit. Normal launch never installs dependencies. The original standalone instructions are archived in [README.upstream.md](README.upstream.md) and do not describe this distribution.

## Build and local installation

### Windows final delivery (2026-10-15)

[0.5.9](https://github.com/nimiplatform/VoiceStudio/releases/tag/v0.5.9) has now
completed its protected tag publication. Exact package, source license, digest
and build provenance passed Registry preparation. [PR 106](https://github.com/nimiplatform/nimi-app-registry/pull/106)
completed final checks and merged after explicit human approval for Windows x86_64 / stable, accepting the recorded limits. Home subsequently discovered,
downloaded, verified and installed the exact 0.5.9 Catalog package. The committed
release is `verified` 0.5.9; the old `user_imported` 0.5.8 record remains intact.
This completes Catalog installation without modifying the old binding or App
assets. Formal Home launched the Catalog package and its bundled Python business
worker; the original six saved voice profiles were visible. Cloud synthesis and
voice-creation selections were blocked because the model list had changed.
Through public AIConfig, both were explicitly reselected as the same
`qwen-audio-3.0-tts-plus` on the existing Dashscope connector and saved successfully.
No endpoint or credential was changed. After the user restored desktop access,
the actual Catalog cloud return completed as recorded below. Earlier development
results retain their original scope.

On 2026-10-15, a new free description and the text “A quiet morning brings a new
story, and every voice deserves to be heard.” completed real voice creation
(`01M4XQ18J7HWA7VHM0JMMHYCXW`) and speech synthesis
(`01M4XQ1E64VRWHT2T16RJVKY5W`) on `qwen-audio-3.0-tts-plus`.
The player reached the end without a decoding error. The native Save As dialog
exported `.nimi/local/exports/catalog-0.5.9-cloud.wav` (330,406 bytes; mono 24 kHz
16-bit PCM; 6.88 seconds). `Catalog 0.5.9 cloud narrator` was saved as a new
profile. Normal close and Home relaunch retained the new profile, its full
description, the input text and the prior six profiles. No old profile was
overwritten, and no subjective voice-quality guarantee is inferred.

The additional finite cloud transcription test did **not** pass. After explicitly
reselecting the same `qwen-audio-3.0-asr-flash-streaming` target from the current
catalog, the native file picker submitted that exported WAV. Job
`01M4XQXAMVE9KMX47MTBWB6XE2` failed with `AI_OUTPUT_INVALID` and action hint
`inspect_dashscope_asr_empty_final_sentence`. The Runtime driver rejects a final
sentence with empty text. The file is valid mono PCM WAV; the [official client
events](https://www.alibabacloud.com/help/en/model-studio/qwen-audio-asr-streaming-client-events)
allow PCM WAV and arbitrary sample rates. At that time the provider/driver
boundary was unresolved; no fabricated transcript, automatic model switch or
repeated resubmission was used. This remains the historical Catalog failure.
The separate [media repair session](codex://threads/01a13b90-15af-7813-bd22-004ddd0e5c8e)
subsequently fixed Runtime's handling of bounded empty final segments and passed
the original WAV through the real development App. The existing transcription
and endpoint regression sections above retain the Job IDs, 14 actual word
timings and subsequent voice-creation/synthesis results. The investigation is
closed; the repaired installed-release media path remains NOT-VERIFIED.

The exact published 0.5.9 package was downloaded and its SHA-256 verified. Its
Home local-import preview passed, but installation on Nimi 0.2.4 was rejected
with “This version is already installed.” Read-only diagnosis found an active
user-imported 0.5.8 release bound to the previous development Runtime installation,
not an installed 0.5.9. The formal installation correctly excludes that foreign
binding from its launch inventory, while the import owner rejects a fresh install
when any committed imported release exists. Consequently Home exposes neither
that old package's update action nor a usable new import on this machine. This
is a Nimi installation-lifecycle limitation; it is not a VoiceStudio cloud-provider
failure. No binding, managed database, old package, voice or project was modified
to bypass it. This describes the earlier local-import blocker; the subsequent
Catalog install and launch above passed. The prior development acceptance below
remains applicable only within its recorded scope.

The ordinary Catalog first installation subsequently passed after explicit
human admission. Runtime's Catalog installer checks the `verified` release
source separately from `user_imported`, so the old imported record did not
collide with this installation. The old record and App-owned assets remain
intact. This resolves the delivery blockage through a supported source; it
does not implement recovery of foreign imported bindings or prove cloud speech.

The Windows x86_64 release line uses published SDK 0.21.0,
Kit/native 0.19.3 and App Tools 0.12.0. Fresh typechecks, 542 Electron tests,
563 business tests with an empty offline Hugging Face cache, the installed-scheme
proxy regression and 30 native bridge tests pass. Windows build and production
pack pass. Setup now prepares its pinned uv and Python worker dependencies in
project-local directories before tests/builds, including on a clean CI runner.
Public Catalog download/install/launch and fresh cloud voice creation/synthesis
passed. The user closed delivery at this Windows x86_64 / stable scope on
2026-10-15, accepting the recorded limits. No superseded pending candidate
remains, and no further build or publication is part of this closeout. Other
platforms and a later Catalog version upgrade remain NOT-VERIFIED. The media
repair results above do not replace the original Catalog transcription outcome.

The separate [Home/Lab exit repair session](codex://threads/01a13b8f-edda-7611-b2cf-b3b13bfefa4c)
also completed Windows product acceptance on the locally installed Nimi
0.2.5-rc.1 candidate, including normal and Runtime-offline exit and retained
data. Development Runtime/Home were restored; the candidate was not publicly
released. Its detailed record remains in Nimi's
`.nimi/local/desktop-exit-20261015/acceptance.txt`; it adds no VoiceStudio media
coverage and does not change the published App package.

Version 0.5.8's protected tag workflow published successfully, but its portable
release-notes field was empty. Version 0.5.9 adds that required declaration;
the immutable 0.5.8 Release is retained and business behavior is unchanged.

The publisher declaration covers general-audience voice creation, realistic
voice replication, optional usage analytics and local export of text/audio/video.
It introduces no account, publication service or new permission. Some WAV/video
paths carry synthetic-content metadata, but the declaration does not claim
uniform marking across every export format. Existing voices and projects remain
in App-owned storage; the technical Electron profile belongs to Nimi.

### Formal Beta acceptance and Bailian endpoint migration (2026-10-12)

The registry-only dependency upgrade passes App Tools sync/check, frozen lockfile validation, renderer/Host typechecks and builds, and all 542 Electron tests. A real fixed-service launch exposed nested pnpm selecting global pnpm 11 under a Corepack-owned pnpm 10 lifecycle. The renderer command now explicitly uses Corepack, preserving its pinned package manager. The original supervised launch failed before this one-line correction and passed afterward; App check passes. Current installed dependencies are SDK 0.21.0, Kit/native 0.19.3, App Tools 0.12.0 and Electron 44.7.0. The existing 563 business-test passes remain applicable to unchanged business code.

[Nimi 0.2.2 Beta](https://github.com/nimiplatform/nimi/releases/tag/nimi/v0.2.2), source `161b7bc29e1ec0e6134e0775d7eeb22adb0fc1ae`, passed CI/security and the complete formal publisher. Its published Windows installer completed successfully, and installed Home/Runtime match the signed inventory. VoiceStudio resumed its existing registration on that fixed service; the five original voice profiles and prior exports remain intact. This is actual Desktop-supervised development acceptance with published dependencies, not a new packaged VoiceStudio release.

Through formal Home's Cloud Services UI, the existing Dashscope connector was migrated from the shared domain to this account's Beijing workspace endpoint, `https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1`. The saved API key was retained. Save & check succeeded with 69 available models. VoiceStudio's stale source-development connector selections were explicitly rebound to this existing fixed-service connector through public AIConfig, retaining `qwen-audio-3.0-tts-plus` for both voice creation and synthesis and `qwen-audio-3.0-asr-flash-streaming` for transcription.

The original design page sent a fresh free description and `Today we begin a quiet story beside the sea.` through the new endpoint, producing a 4.16-second take. Playback reached its end with no decoding error. The `Nimi 0.2.2 Bailian narrator` profile and original description survived reload, and the new take played to completion again from history. The original audio-file input then transcribed the existing 0.8-second `installed-welcome.wav` clip to `Welcome back.` through the selected Cloud ASR; its saved result survived reload. This finite-file check is not a new human microphone test. The native picker was displayed, but the automation tool could not target its child window; it was canceled normally and the existing renderer file input supplied the same file. Native file-picker completion is not claimed from that check.

The retired `qwen-voice-design` creation path is excluded from accepted operation under the official notice cited below; changing endpoint does not restore it. No MiMo substitution, forced success or broader Qwen3 retirement claim was made. Nimi 0.2.2's catalog still offers the historical Qwen3 VD selection, so it must not be selected for fresh voice creation; catalog cleanup is not included in the immutable 0.2.2 release. A separate minor App presentation issue remains: the optional trait mapper may show “unrecognized” words even though the complete free description is retained and generation succeeds. Gemma and Jev Ultrafast model-quality work remains deferred. Newly packaged-App, macOS/Linux and other unrun journeys remain **NOT-VERIFIED**.

### Published-package acceptance (2026-10-11)

The original Windows development registration launches through Desktop with the published SDK 0.21.0 / Kit 0.18.1 / App Tools 0.11.4 combination and retains the existing voices, projects and result library. Prior upgrade checks, 541 Electron tests, 561 business tests, the installed-scheme protocol regression, renderer/Host builds and frozen-lockfile validation remain applicable. A real Runtime restart exposed a configuration Retry that never reopened the technical session; settings now checks the public auth status before reading and clears a refused snapshot. Its regression and type checks pass, and a second real Runtime restart verified recovery through Retry without restarting the App.

The old Cloud selections required explicit reselection after the model catalog changed. Reselecting the original ASR model restored readiness: the normal file input transcribed the existing `installed-welcome.wav` acceptance clip to `Welcome back.`, and the result remained readable and editable after reload. Local voice creation and synthesis also ran: Home repaired the existing VoxCPM2 and Qwen3 voice-library environments; an imported 3.6-second acceptance reference was saved as `Published packages reference 2026-10-11`. With matching local Qwen3 voice creation and Qwen3 TTS Base synthesis, a fresh 97-character request produced 6.8 seconds of audio and played to the end with no decoding error. The new result survived reload and played again from the history panel. Cross-model use of a Qwen3 voice with VoxCPM2 was correctly rejected. The device speech default was restored to its original VoxCPM2 after this temporary Qwen3 acceptance.

Source separation now uploads canonical audio through the public artifacts API, explicitly converts the owned input to 44100 Hz stereo when required, and submits `sourceAudio` instead of inline bytes. Eight focused Host/settings regressions and type checking pass, including cancellation while preparing audio; App Tools check passes.

The original dubbing workspace transcribed the existing short video locally, translated its two lines into Spanish through Nimi, and generated both speech segments. The new 5.12-second Spanish preview played to completion without a media error and remained available after reload. That video reused its prior ingest, so separation was checked independently by importing the real 3.6-second `cloud-public-clone.wav` through the original file input: a new audio-separate Job `01M4NQG1N14ZVVQ3TFCH8RPYGH` ran, fresh vocals and background WAVs were saved in the new App job `1c15c121-72aa-4645-b042-47e60d648842`, and subsequent real transcription returned `A clear voice makes the story easy to follow.` These checks used matching local models; they do not establish Cloud success or subjective voice quality.

Initial Cloud runs failed with `AI_MEDIA_OPTION_UNSUPPORTED` (Job `01M4NJC5YNY2CGXEM82PQM0HFH`), `AI_MODEL_NOT_FOUND` for `qwen3-tts-vd-2026-01-26` (Job `01M4NJN8C195399H73RBYAVVBM`), and `ai-input-invalid` during the short video's timestamped transcription (Job `01M4NPWJR1CYV14AZ5KS5JCVQ4`). Those error codes alone did not establish a provider defect or prove that the failed synthesis request contained a newly created voice. The follow-up below supersedes the earlier attribution.

### Cloud speech repair (2026-10-12)

The failing free-description journey was reproduced through the original design page. The retired OmniVoice tag filter discarded prose in the renderer, generation hook and multipart/profile serializers; the captured synthesis consequently had no voice reference and Dashscope rejected it as an invalid voice. The App now preserves descriptive text through generation and saved profiles, keeps explicit trait controls alongside it, retains the description on reload, and refuses an empty design before inference. The ordinary trait presets remain usable. No SDK, Kit or Runtime patch was required; temporary Runtime diagnostics were removed.

Timestamped dubbing transcription had a separate App input error: separated vocals were stereo, while the selected finite transcription contract requires mono PCM WAV. The request copy is now downmixed without changing the original file, sample rate, frame count or timing. The regression failed before the fix. All 563 business tests, 542 Electron tests, type checking and renderer/Host builds passed; the final description-composition adjustment also passed all 24 affected renderer tests.

With the original Cloud `qwen-audio-3.0-tts-plus` voice creation and synthesis selections, the formerly rejected free description generated a new 3.44-second take for `Today we begin a quiet story beside the sea.` It played to completion without a decoding error, and the description and take remained after reload. Uploading the original `dub-input.mp4` through the dubbing page then completed real Cloud `qwen-audio-3.0-asr-flash-streaming` transcription with word timing, displaying `Schedule a meeting with Pat for Tuesday at three PM and remind me to bring the quarterly report.`

The additional Qwen3 configuration previously **FAILED**: `qwen-voice-design` targeting the documented `qwen3-tts-vd-2026-01-26` returned `AI_MODEL_NOT_FOUND` during voice creation (Job `01M4NTG9JWCYD3953N6ZCRH11N`). The follow-up inspection of the signed-in Alibaba consoles and the [current Qianwen Voice Design API](https://platform.qianwenai.com/docs/api-reference/speech-synthesis/voice-design/http-api) found an explicit notice that Qwen voice design has been retired. Its current disposition is **RETIRED**, not an unresolved endpoint repair. The documented replacement uses `voice-enrollment` with supported Qwen-Audio-TTS/CosyVoice targets; this does not establish availability of the old `qwen-voice-design` target. Separately, the [official migration notice](https://www.aliyun.com/notice/118679) states that the shared DashScope domain entered maintenance on 2026-09-30, with existing service retained. This account's Beijing workspace endpoint migration and the actual published-service VoiceStudio return passed as recorded above. MiMo is not substituted or counted as the retired voice-design path passing. The supported Qwen Audio 3.0 selections remain active. Native export and unrun installed/cross-platform journeys remain **NOT-VERIFIED** on this source revision.

```powershell
pnpm exec nimi-app test
pnpm exec nimi-app build --target windows-x86_64
pnpm exec nimi-app pack --target windows-x86_64 --production
```

The production pipeline bundles the existing renderer, protected Electron Host, frozen Python business worker, native desktop helper and FFmpeg/ffprobe. Import the resulting `.nimiapp` with Nimi Desktop and grant App Access. Windows is the first actual acceptance target. Other platforms, Catalog download and public publication are separate and have not been verified.

Versions 0.5.3, 0.5.4 and 0.5.5 are local adaptation updates: Desktop correctly requires a newer version for each installed update. These version changes do not publish a release.

## Data and privacy

Existing SQLite data, voice recordings and outputs remain in the App data directory (`%APPDATA%/OmniVoice` by default). Packaged Electron browser state uses `%APPDATA%/OmniVoice/electron-profile`; development uses Desktop's supervised profile. Story/audiobook projects can be exported and imported as `.voicestudio.json`. Those files reference voices and audio in the App library; they do not embed the media or transfer Nimi credentials. No automatic developer-profile migration or user-data deletion is performed.

Analytics remains opt-in. AI routing follows the user's Nimi configuration, so local-only behavior depends on that choice. Synthesized WAVs pass through `mark_synthetic` and carry file metadata identifying synthetic content. Neural AudioSeal marking is not applied by this integration; metadata can be removed by external re-encoding.

## Current acceptance

| Product task | Verified scope |
| --- | --- |
| Reference voice / cloning | Saved voice and transcript; real Nimi voice creation and synthesis; completed artifact recovery after carrier repair; App playback; identity lock; native WAV export |
| Voice design | Real description-based design and synthesis; App playback; saved the audition itself as the voice reference |
| Stories / audiobooks | Two saved voices, editable lines, saved project, interrupted-run recovery, real MP3 and M4B render and playback; native MP3 export; M4B chapter timestamps verified; project JSON export/import passed |
| File / windowed transcription | Real file ASR and Nimi text refinement; manual correction, reload retention and native TXT export. Microphone capture start/pause/resume/cancel passed. Real PCM replay returned partial, utterance and EOF. Installed 0.5.8 also passed actual human Chinese dictation, raw TXT export and restart retention with cleanup off; the user confirmed the recognized disfluency matched their speech |
| Video dubbing / translation / export | Real separation and timed ASR; source and Spanish translation editing; consistent reference voice; two synthesized segments; video playback; native MP4/SRT export. The default exported track matches the Spanish mix |
| Batch and additional audio tools | Original installed 0.5.4 coverage remains bounded; see the development follow-up below for newly verified paths and source fixes |
| Windows production artifact | Official build and production pack passed; frozen worker health and UTF-8 voice persistence passed |
| Desktop installed 0.5.4 | Normal update from 0.5.3, launch, App Access and business API passed. Existing history played; a new reference-voice “Welcome back.” take completed through Nimi, played and saved as WAV. Project JSON imported, opened and saved; after a normal Desktop stop/start, both voices, three history entries, the new export and the reopened mixed-voice project remained available |

Actual samples and local acceptance scratch are under `.nimi/local/` and excluded from Git. Playback verification establishes decodable, non-muted media reaching playback end; voice quality still needs human listening.

### Development follow-up after the installed 0.5.4 acceptance

These source changes are being verified with `pnpm dev` and its exact Desktop-supervised Electron CDP. The previously accepted installation is retained; ordinary business changes do not trigger another release or installation round.

- **Batch:** two real Local jobs completed sequentially, one with a designed preset/background preservation and one with a saved voice/no background. Queued cancellation and retry ran the second job exactly once. Both exported videos decoded and played to the end (2.987 seconds). Preset auditions now persist with the dub project, so later edits use the same reference. Cleanup uses the existing reference-safe dub cleanup. Stale queue tickets no longer replay a retried job.
- **Tools:** real direction analysis, text-length rate estimates and ffprobe passed. A source clip was transcribed and synthesized into the saved designed voice, duration matched from 5.15 to 5.15008 seconds, stored and played. A/B comparison generated and played both saved voices (2.56 and 3.6 seconds). Conversion now completes processing before publishing history and propagates cancellation through duration matching.
- **Longform:** EPUB import preserved the normalized Markdown contents. The same 963- and 93-character chapters were rendered with the saved Cloud designed voice; the first crossed the 800-character chunk boundary. Cancellation after the first completed chapter retained the real cache and marked the App job cancelled. After a business-worker restart, resume reused the first chapter. A media subprocess stdin isolation defect then stalled M4B assembly; its regression failed before the fix and passed after it. The final resume reused both chapters without new AI, produced a 67.21-second M4B (AAC, 24 kHz, mono), and played completely. Chapter boundaries are 0–59.93 and 59.93–67.21 seconds. The first native Save As attempt was blocked by window control. The later 0.5.6 installed result-library export passed and retained the exact original bytes; see below.
- **Text Cloud baseline:** only `text.generate` was explicitly changed from Local to Deepseek `deepseek-v4-pro`; other capabilities stayed Local. Self-authored non-sensitive direction/rewrite inputs and fictional-name Spanish translation ran through the real App text paths. The JSON/transport paths passed. Direction analysis inferred extra emotions; the rewritten line reported a 4.8-second text estimate for a 4-second slot, so it is not claimed to meet a measured duration. Translation preserved the fictional names, explicit `Blue Lantern` glossary entry and Tuesday-afternoon report review. Requests and original outputs are retained under `.nimi/local/extended-acceptance/` for the later same-input comparison.
- **V4.1 Flash text baseline:** the same three requests subsequently passed with the selected `deepseek-flash` API target. Direction returned calm/neutral/slow/conversational/neutral without extra emotion tags. Translation retained names, the explicit glossary and the report-review facts. Rate rewriting retained the meeting, report, everyone and figures, but estimated 5.933 seconds for the 4-second slot; measured audio fitting is not claimed. These are separate results from the older v4-pro baseline.
- **Cloud voices:** the approved official public sample URI created a voice and a playable 3.6-second take. Locking stored the real audition, transcript and formal VoiceAsset ID; another 3.92-second take reused that identity. Pure text design produced a 2.88-second audition that was played and saved with its actual VoiceAsset. URI-only sources save without downloading or running AI; optional preview downloads enforce public network boundaries. This machine resolves the official preview host to a non-public address, so the App preview downloader refuses it; Cloud creation via the formal URI carrier succeeded independently. No local file is published to obtain a URL. Editing a reference clears its old URI/identity, while changing a saved design recipe detaches the old voice rather than ignoring the edits. Expired or incompatible assets fail explicitly. A voice identity does not guarantee identical audio or prosody on every take.
- **Cloud transcription:** real requests exposed and fixed a Runtime alignment rejection on whitespace-only provider items. Typed word timings were then returned without invented timestamps. Automatic input-language detection returned a translation for two English samples; Local Whisper recognized the exact new Cloud audio as English. The new file/recording language selector passes the public `language` field. With explicit English, the same Cloud ASR returned the original English sentence in 2.312 seconds for 3.92 seconds of audio. Manual punctuation correction survived reload; raw text, corrected text, requested language and unknown detected language remain distinct. Automatic-mode fidelity remains a model limitation under investigation; choose a known input language. No private reference recording was sent to Cloud.
- **UI integration:** Kit styles and the base light/dark themes now share the App's Tailwind 4 CSS entry. This fixed unstyled tokens and a long model picker whose action buttons were outside the viewport; ordinary mouse selection now works.
- **Configuration and checks:** the delivered Kit repair passed real Cloud → Local selection, draft-without-write, Save and restore. The App uses selected `referenceAudioInput` metadata for URI/bytes/transcript handling; the Runtime repair restored that metadata in effective Cloud selections. Official check/test passed with 528 Electron tests, 557 Python/business/mechanical checks and 30 native tests, plus the real Electron protocol regression. The source version is now 0.5.5 for one concentrated local installed update from 0.5.4.
- **Remaining scope:** large-book performance, watch folders, PDF variants, global shortcut insertion, account switching and other platforms remain NOT-VERIFIED. The initially deferred production UI checks were later resumed when computer control recovered; see the installed results below. M4B result-library export required the 0.5.6 repair. Existing installed 0.5.4 and Local product results above remain valid for their stated scope.

### Platform changes and limits

The same-package reference verified protected session, App Access, AIConfig, voice creation, synthesis and Desktop package installation before product integration. Shared platform work added the design/reference voice-library recipe, repaired Node artifact-stream EOF cleanup and documented storage adoption's normalized filename. Runtime `58637f121` repaired selected Cloud voice capability metadata and filtered whitespace-only ASR alignment items while retaining real provider word times. Kit in the final `1c5baa05f` package set repaired Cloud-to-Local selection. Runtime `322a8fde1` fixed Gemma JSON-object Driver mapping by supplying an explicit object schema; the unchanged product translation request then passed strict completion validation. The App uses the returned `asset.relativePath` for reads and cleanup. Kit `b279ac4e1` fixes origin derivation for Electron custom schemes while retaining exact renderer URL validation; it addresses the first installed launch rejecting `app://voicestudio`. The App also registers its own scheme and Kit’s public asset descriptor in a single Electron call; a real hidden Electron regression verifies GET and POST through the production protocol, because a second registration disabled fetch while leaving IPC available.

Qwen3 Base reference synthesis uses a saved reference voice. It does not consume speech-style instructions or OmniVoice expression tokens. Speech speed is applied by App-owned FFmpeg processing. Voice design descriptions belong to voice creation. Previews use cancellable finite Jobs; continuous TTS streaming is not claimed. Dictation recognizes buffered audio windows, not a native low-latency stream. For the real 5.15-second replay, the final utterance reported 13.766 seconds for ASR plus text refinement on the current model/machine; no low-latency guarantee is made. Actual human Chinese microphone recognition passed on installed 0.5.8 as recorded below; global shortcut insertion remains NOT-VERIFIED. Multi-speaker identification requires manual assignment until a matching public Nimi contract is available. A real admitted synthesis Job reached CANCELED after the App cancellation action (2026-09-16 01:54:52 UTC); previous history stayed unchanged and the original draft was restored. This regression exposed and fixed a Python HTTP middleware disconnect issue; worker authentication now preserves the original ASGI receive channel. Interrupted story recovery was tested with the actual saved manifest. Additional timing strategies, account switching and cross-platform builds remain NOT-VERIFIED; the development follow-up above records newly covered batch, bounded longform and Cloud paths.

Engineering verification: app-tools `check` and `test` passed; the test command covers Electron type checking, all 21 locales, renderer/Host tests, Python business and mechanical checks with an empty offline HF cache, the native helper, and a real isolated Electron protocol GET/POST regression (not installed product acceptance). The installed 0.5.4 baseline passed 522 Electron tests, 545 Python/business/mechanical checks and 30 native tests; the 0.5.5 follow-up counts are recorded above. Windows `build --target windows-x86_64` and `pack --target windows-x86_64 --production` passed. The artifact is `dist/nimi-app/nimiplatform.voicestudio-0.5.4-windows-x86_64.nimiapp`; its generated `.target.json` holds the size, digest and observed unsigned production posture. Desktop local update, launch and the agreed installed business/data-retention checks passed on Windows. The installed short take is available at `.nimi/local/exports/installed-welcome.wav` (PCM16, 24 kHz, mono, 0.8 seconds). That acceptance ended on the restored project; later development runs used the separate supervised profile. Catalog download, public publication and other target machines remain NOT-VERIFIED; this work does not claim those results.


### 0.5.5 local update artifact

Windows build and production pack passed for `dist/nimi-app/nimiplatform.voicestudio-0.5.5-windows-x86_64.nimiapp` (1,020,556,210 bytes; SHA-256 `f1175cae19a10d03647005efc542ed871a3d0c821f4f66baac65e3e57b57dd51`). The platform coordinator completed the normal Desktop update from 0.5.4 and launched the installed App. At that handoff, the installed run was running, App Access was available, the renderer loaded app://voicestudio/index.html, and the packaged business worker reported ready on port 3900. AIConfig revision 10 retained five ready capabilities and the selected routes/models. Read-only checks retained four specified old/new voices, five specified history records and six media files including the 67.21-second book. Anonymous business requests still return 403; no private worker credential was extracted to bypass that boundary. After computer control recovered, the installed UI showed four voices and nine history entries. The saved 2.88-second designed take played to completion and was exported through native Save As (138,406 bytes, 24 kHz mono). The 67.21-second M4B also played completely. Mixed voices acceptance reopened with its title, both original lines, default reference voice and the second line's designed voice preserved. The completed-book result row had no export action; that specific defect is repaired in 0.5.6 below. Development projects remain in the separate supervised browser profile; no automatic migration into the installed profile is claimed.

The complete 67.21-second book is also retained as `.nimi/local/extended-acceptance/cloud-library.m4b`, copied from the actual App output for review. This copy does not retroactively establish native Save As success.

### Completed-result export repair (0.5.6)

Installed 0.5.5 verification found that the Projects library could play completed story/audiobook results but could not export them after their original editor session was gone. Version 0.5.6 adds Download on those result rows, using the existing trusted native save flow and the original MP3/M4B file. It does not regenerate speech or invent an editable project. A pending save blocks duplicate actions; cancellation writes no export-history record. The focused UI regression failed before the change and all three cases passed afterward. Official check/test/build/production pack passed for 0.5.6: 531 Electron tests, 557 Python/business/mechanical checks, 30 native tests and the real Electron protocol regression. The package is `dist/nimi-app/nimiplatform.voicestudio-0.5.6-windows-x86_64.nimiapp` (1,020,559,308 bytes; SHA-256 `7f5faefd822e5fc9d4ed4c811574b3e7a667d2ab540ec05d05095fe27cae5ba4`).

Desktop completed the normal 0.5.5 → 0.5.6 update and launch with App Access available. In the installed Projects library, Download on the existing 67.21-second book opened Windows Save As and wrote `.nimi/local/exports/installed-0.5.6-cloud-library.m4b`. Its 866,114 bytes and SHA-256 `a9c9c83082a358b2ae1c7a507f7be3d26cccb5a5727d6ad0a7eddcb7889937a0` exactly match the App's original output, so the existing AAC 24 kHz mono/two-chapter validation applies without another render. The App added the successful export record. This closes the previously deferred native M4B export; no new inference ran. The installed App remains running and development remains stopped. No public publication or Catalog submission was performed.

### Shared dictation input language (0.5.7)

The previous file/recording language selector did not reach continuous microphone recognition. The input-language setting now has one persisted value shared by uploaded files, completed recordings, page dictation and the global shortcut widget. Each live session captures it before requesting microphone access; its protected WebSocket and all partial, utterance and EOF-tail ASR calls use that captured language. Auto remains empty. Changing the preference affects new sessions only; it never changes a buffered session midway. Requested input language stays separate from the model's detected language in saved transcripts. The widget shows its captured language, and the page label stays on one line.

These changes reuse the existing Nimi ASR language field and do not change model routes, silence segmentation or cancellation. The existing cleanup setting is restored at **Settings → General → Dictation cleanup**, with a direct link from Transcriptions, separately from Nimi model configuration. Its default is unchanged: when enabled, finalized recognized text is sent to the configured Nimi text model through that model’s Local or Cloud route. Turn it off in the UI for raw-ASR-only testing; partial drafts are not refined and saved raw text remains separate. Closing and reopening the settings retains the chosen value. The global widget uses the same business preference as page dictation. Targeted frontend and backend regressions failed before the fix and passed afterward. At this preparation stage human microphone recognition was not yet verified; the later installed 0.5.8 result is recorded below, separately from protocol tests. No new AI calls or development Host were started for this repair.

The 0.5.7 Windows package is `dist/nimi-app/nimiplatform.voicestudio-0.5.7-windows-x86_64.nimiapp` (1,020,573,896 bytes; SHA-256 `48654c93291bc2b5a34de7873806cae825e1e0ea38a2f0279ac9940dee42be94`). Desktop completed the normal update and launched the exact new release with App Access available. In the installed UI, Chinese input language remained selected after navigation, and Dictation cleanup remained off after leaving and reopening General settings; its dependent options were disabled. No microphone capture or new AI request was started during these preparation checks. At that stage human recognition was pending the user's explicit route choice and actual reading. The language search placeholder currently exposes `common.search`; this observed cosmetic issue did not block selecting the language and is not a reason to regenerate this accepted package.

### Quiet-input handling and useful failures (0.5.8)

The first human dictation attempts failed with Runtime `AI_OUTPUT_INVALID`; the App displayed only a failure heading because it discarded WebSocket and microphone error details. The original combined Runtime hint cannot identify the exact failing branch for those attempts. A separate controlled replay proved that the old App submitted 0.6 seconds of pure zero PCM before speech; Runtime rejected that Job with `inspect_dashscope_asr_empty_final_sentence`.

The App now uses its existing RMS threshold to gate recognition, retaining 200 ms of quiet pre-roll rather than submitting silent waiting periods. Pure silence followed by EOF ends an empty App session without an ASR call, without a history entry, and without pretending Runtime returned `no_speech`. Speech windows keep the captured input language, normal segmentation, cancellation and EOF handling. Page and global-widget errors retain a scrubbed actual cause/Job ID, with localized fallbacks when no cause exists; later socket closure cannot overwrite the first failure. Diagnostic logs keep failure class/Job identity, not audio or recognized text.

After fail-before/pass-after regressions, a real protected App WebSocket replay used two already approved synthetic English clips, leading silence and a pause: all 129,280 samples (8.08 seconds) were sent, both utterances completed and the EOF summary retained the same total duration. Recognition returned “May” instead of the generated script’s “Today” in the second sentence; that difference was retained, not corrected into a false perfect result. A separate two-second all-zero replay ended an empty App session. These replays did not use a microphone and do not establish that the original human Chinese path is fixed. The subsequent human re-verification is recorded below. The selected npm package combination is unchanged; the Runtime diagnostic split is platform commit `d1ffdac28`.

The 0.5.8 Windows package is `dist/nimi-app/nimiplatform.voicestudio-0.5.8-windows-x86_64.nimiapp` (1,020,593,899 bytes; SHA-256 `7b06663c7e18b51d620bdc81d6efc213547cebe2cebe46bf792ad49681449b2f`). Desktop completed its normal local update and launched the exact new release. Installed UI checks retained Chinese input language, cleanup off with its three dependent options disabled, and the four existing voices. App Access remained available and AIConfig revision 10 retained the ready Dashscope ASR selection. No microphone capture was started during these preparation checks. Human recognition was not claimed from those preparation checks or the synthetic replay.


### Installed human dictation and account recovery

With explicit user approval for the existing Dashscope Cloud route, Chinese input language and cleanup off, installed 0.5.8 captured actual human speech and saved two raw utterances (displayed durations 4.4 and 6.7 seconds). The user confirmed that the repetition in the second utterance was their own spoken correction, not an ASR or stitching defect. The original recognized text was left unchanged. Native export wrote `.nimi/local/exports/installed-0.5.8-live-zh-raw.txt` (189 bytes), containing each utterance once. Requested input language remained `zh`; the model's unknown detected language was not relabeled as Chinese. Both original records and their metadata survived a normal stop and launch. Existing manual-edit/save verification was reused rather than altering these faithful human results.

After that restart, Desktop reported that its account session could no longer refresh; the old App session was revoked. This was kept separate from the successful recognition/export/storage results and was not treated as an App lifecycle defect. The user completed the normal Desktop login. With no active inference, a normal stop and launch of the same 0.5.8 installation restored authenticated operation: App Access available, five ready capabilities at AIConfig revision 10, a green Nimi indicator and enabled input controls. The two human records remained intact. No code change, repack, new model call or repeated recording was used for account recovery. The installed App is left running and development is stopped; the selected Windows scope is complete. Public publication and Catalog submission remain separate and were not performed.

## Support

For missing AI access or model configuration, check Desktop App Access and **Settings → Nimi**. For an App startup failure, restart from Desktop and retain the visible error, App version and affected action for the fork maintainer. Keep the disclosed data directory intact; deleting voices or projects is not a repair step. Do not include credentials in diagnostic material.

## License and upstream

This fork retains the original AGPL-3.0 license, notices and contributor attribution. Adaptation began at upstream baseline `4e55180f700e2ce1b39195ec7377b9b3da8e20b2`. Archived upstream workflows and installation material are historical references, not active Nimi release instructions. This work does not publish a release or submit a Catalog entry.
