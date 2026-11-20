import { useState, type Dispatch, type SetStateAction } from 'react';
import { isAndroidWorkspace, readWorkspaceDraft, workspaceUiMessage } from '../web-connection';

/** The feature still owns these UI drafts; PC jobs and saved objects are never stored here. */
export function useRemoteUiDraft<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const restore = () => isAndroidWorkspace() ? readWorkspaceDraft<T>(key) ?? initial : initial;
  const [state, setState] = useState(() => ({ key, value: restore() }));
  let value = state.value;
  if (state.key !== key) { value = restore(); setState({ key, value }); }
  const update: Dispatch<SetStateAction<T>> = (next) => setState(previous => {
    const current = previous.key === key ? previous.value : restore();
    const result = typeof next === 'function' ? (next as (value: T) => T)(current) : next;
    if (isAndroidWorkspace()) workspaceUiMessage({ type: 'draft', key, value: result });
    return { key, value: result };
  });
  return [value, update];
}
