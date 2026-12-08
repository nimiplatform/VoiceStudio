import { useState, type Dispatch, type SetStateAction } from 'react';

/** The feature owns these in-memory UI drafts; PC jobs and saved objects are never stored here. */
export function useRemoteUiDraft<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState(() => ({ key, value: initial }));
  let value = state.value;
  if (state.key !== key) {
    value = initial;
    setState({ key, value });
  }
  const update: Dispatch<SetStateAction<T>> = (next) =>
    setState((previous) => {
      const current = previous.key === key ? previous.value : initial;
      const result = typeof next === 'function' ? (next as (value: T) => T)(current) : next;
      return { key, value: result };
    });
  return [value, update];
}
