import { workspaceLocalStorage } from '../../../../../../frontend/src/utils/browserWorkspaceStorage';
import type { HistoryItem, Profile } from '@/lib/api/types';
import {
  instructToVdStates,
  mergeDescribedAttrs,
  buildDesignInstruct,
} from '../../../../../../frontend/src/utils/voiceInstruct';
import { pickDesignSeed } from '../../../../../../frontend/src/utils/seed';
export const STORAGE = 'voicestudio.design.v1';
export const DESIGN_DRAFT_EVENT = 'voicestudio:design-draft';

/** Keep the full description while making explicit trait controls take priority. */
export function designInstruction(attrs: Record<string, string>, description: string): string {
  const traits = buildDesignInstruct(attrs, '').instruct;
  const prose = description.trim();
  if (!prose) return traits;
  return traits ? `${prose}\nVoice traits (take priority): ${traits}.` : prose;
}

export interface DesignDraft {
  text: string;
  description?: string;
  attrs: Record<string, string>;
  seed: number;
  profileId: string | null;
}

export function editDesignAttributes(draft: DesignDraft, attrs: Record<string, string>): DesignDraft {
  const next = mergeDescribedAttrs(attrs);
  const changed = Object.keys(next).some((key) => next[key] !== draft.attrs[key]);
  return changed ? { ...draft, attrs: next, profileId: null } : draft;
}

export function readDraft(): DesignDraft {
  try {
    const value = JSON.parse(workspaceLocalStorage.getItem(STORAGE) || '{}');
    return {
      text: typeof value.text === 'string' ? value.text : '',
      description: typeof value.description === 'string' ? value.description : '',
      attrs: mergeDescribedAttrs(value.attrs),
      seed: Number.isInteger(value.seed) ? value.seed : pickDesignSeed(false, null),
      profileId: typeof value.profileId === 'string' ? value.profileId : null,
    };
  } catch {
    return {
      text: '',
      description: '',
      attrs: mergeDescribedAttrs(),
      seed: pickDesignSeed(false, null),
      profileId: null,
    };
  }
}

export function writeDraft(draft: DesignDraft) {
  try {
    workspaceLocalStorage.setItem(STORAGE, JSON.stringify(draft));
  } catch {
    /* The mounted workspace can still receive the in-memory draft. */
  }
  window.dispatchEvent(new CustomEvent<DesignDraft>(DESIGN_DRAFT_EVENT, { detail: draft }));
}

/** Rebuild the Voice Design workspace from a generation-history recipe. */
export function designDraftFromTake(item: HistoryItem): DesignDraft {
  return {
    text: item.text,
    description: item.instruct ?? '',
    attrs: mergeDescribedAttrs(instructToVdStates(item.instruct ?? '')),
    seed: item.seed ?? pickDesignSeed(false, null),
    profileId: item.profile_id,
  };
}

/** Restore a saved design recipe without leaking values from the previous voice. */
export function restoreDesignProfile(
  profile: Profile,
  fallbackSeed: number,
): Pick<DesignDraft, 'attrs' | 'seed' | 'profileId'> & { language: string } {
  const editedAttrs = instructToVdStates(profile.instruct ?? '');
  let attrs = editedAttrs;
  if (profile.vd_states) {
    try {
      const parsed = JSON.parse(profile.vd_states);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        // vd_states is the saved source of truth for explicit controls. Keep
        // any values that are only represented in the descriptive prompt.
        attrs = { ...editedAttrs, ...(parsed as Record<string, string>) };
      }
    } catch {
      /* The complete instruct-derived fallback remains usable. */
    }
  }
  return {
    attrs: mergeDescribedAttrs(attrs),
    seed: profile.seed ?? fallbackSeed,
    profileId: profile.id,
    language: profile.language || 'Auto',
  };
}
