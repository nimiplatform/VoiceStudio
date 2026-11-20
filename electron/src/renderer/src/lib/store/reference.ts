import type { Profile } from '@/lib/api/types';
import { Store } from '@tanstack/store';
import { useStore } from '@tanstack/react-store';
import { CLONE_MAX_SECONDS, REF_HARD_MAX_SECONDS } from '@/lib/api/generate';
import { probeAudioDuration } from '@/lib/audio/probe';
import { createObjectUrl, revokeObjectUrl } from '@/lib/audio/object-url';
import { patchCloneSettings } from './clone-settings';
import { isAndroidWorkspace, readWorkspaceDraft, workspaceUiMessage } from '../web-connection';

export interface ReferenceState {
  sourceUri?: string;
  sourceMime?: string;
  pending?: boolean;
  file: File | null;
  durationSeconds: number | null;
  objectUrl: string | null;
}

export interface SetReferenceResult {
  /** False when the clip was rejected (longer than REF_HARD_MAX_SECONDS). */
  ok: boolean;
  durationSeconds: number | null;
  /** Longer than the CLONE_MAX_SECONDS recommendation: accepted; the UI says what the engine uses. */
  tooLong: boolean;
}

const EMPTY: ReferenceState = { file: null, durationSeconds: null, objectUrl: null };

export const recordingBusyStore = new Store(false);
export function setRecordingBusy(busy: boolean) {
  recordingBusyStore.setState(() => busy);
}

const restored = isAndroidWorkspace() ? readWorkspaceDraft<Omit<ReferenceState, 'objectUrl' | 'pending'>>('reference') : undefined;
export const referenceStore = new Store<ReferenceState>(restored ? { ...restored, objectUrl: restored.file ? createObjectUrl(restored.file) : null } : EMPTY);

// Monotonic token so a slow probe for an older pick can never overwrite a
// newer one (drop two files quickly, or clear while a probe is in flight).
let latestPick = 0;

export function useReference(): ReferenceState {
  return useStore(referenceStore);
}

function replaceState(next: ReferenceState): void {
  revokeObjectUrl(referenceStore.state.objectUrl);
  referenceStore.setState(() => next);
  if (isAndroidWorkspace()) {
    const { objectUrl: _url, pending: _pending, ...draft } = next;
    workspaceUiMessage({ type: 'draft', key: 'reference', value: draft });
  }
}

export function clearReference(): void {
  latestPick += 1;
  replaceState(EMPTY);
}

/** A URI is a usable source independently of an optional local preview copy. */
export function setReferenceUri(uri: string, mime: string): void {
  const url = new URL(uri.trim());
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.hash)
    throw new Error('Use a public HTTP(S) audio URL without credentials or fragments');
  latestPick += 1;
  patchCloneSettings({
    selectedProfileId: null,
    refText: '',
    instruct: '',
    denoise: false,
  });
  replaceState({ ...EMPTY, sourceUri: uri.trim(), sourceMime: mime });
}

/** Reference identity is independent of the script's output language. */
export function selectCloneProfile(
  profile: Pick<
    Profile,
    | 'id'
    | 'ref_text'
    | 'instruct'
    | 'language'
    | 'ref_audio_uri'
    | 'nimi_voice_asset_id'
    | 'locked_nimi_voice_asset_id'
  >,
): void {
  clearReference();
  patchCloneSettings({
    selectedProfileId: profile.id,
    refText: profile.ref_text ?? '',
    instruct: profile.instruct ?? '',
    ...(profile.ref_audio_uri ||
    profile.nimi_voice_asset_id ||
    profile.locked_nimi_voice_asset_id
      ? { denoise: false }
      : {}),
  });
}

/**
 * Set (or clear) the reference clip. Probes the duration first: clips over
 * REF_HARD_MAX_SECONDS are rejected outright (automatic passage selection
 * stops there); clips over CLONE_MAX_SECONDS are accepted with `tooLong`, and
 * the engine keeps as much of them as it can use (#2281). Picking a file
 * deselects any saved voice — exactly one of the two feeds `/generate`.
 */
export async function setReferenceFile(file: File | null, source?: { uri: string; mime: string }): Promise<SetReferenceResult> {
  const pick = ++latestPick;
  if (!file) {
    replaceState(EMPTY);
    return { ok: true, durationSeconds: null, tooLong: false };
  }
  referenceStore.setState((state) => ({ ...state, pending: true }));
  let durationSeconds: number | null;
  try {
    durationSeconds = await probeAudioDuration(file);
  } finally {
    if (pick === latestPick) referenceStore.setState(({ pending: _pending, ...state }) => state);
  }
  const superseded = pick !== latestPick;
  if (durationSeconds !== null && durationSeconds > REF_HARD_MAX_SECONDS) {
    return { ok: false, durationSeconds, tooLong: true };
  }
  const tooLong = durationSeconds !== null && durationSeconds > CLONE_MAX_SECONDS;
  if (!superseded) {
    // A new raw recording/upload is a new voice identity. Do not silently
    // carry the previous saved profile's transcript or delivery direction into
    // it. Output language belongs to the script and must survive voice changes.
    patchCloneSettings({
      selectedProfileId: null,
      refText: '',
      instruct: '',
      ...(source ? { denoise: false } : {}),
    });
    replaceState({ file, durationSeconds, objectUrl: createObjectUrl(file),
      ...(source ? { sourceUri: source.uri, sourceMime: source.mime } : {}) });
  }
  return { ok: true, durationSeconds, tooLong };
}
