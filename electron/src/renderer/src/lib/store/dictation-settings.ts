import { workspaceLocalStorage } from '@shared/utils/browserWorkspaceStorage';
import { useSyncExternalStore } from 'react';
import { LANGUAGES } from '@/lib/languages';
import { onStorageKey } from '@/lib/storage-events';

const STORAGE_KEY = 'voicestudio.dictation-settings.v1';
const listeners = new Set<() => void>();

onStorageKey(STORAGE_KEY, () => {
  listeners.forEach((listener) => listener());
});

function read(): { aecEnabled: boolean; inputLanguage: string } {
  const defaults = { aecEnabled: false, inputLanguage: 'Auto' };
  try {
    if (typeof localStorage === 'undefined') return defaults;
    const saved = JSON.parse(workspaceLocalStorage.getItem(STORAGE_KEY) || '{}');
    return { aecEnabled: saved?.aecEnabled === true,
      inputLanguage: typeof saved?.inputLanguage === 'string' && LANGUAGES.includes(saved.inputLanguage)
        ? saved.inputLanguage : 'Auto' };
  } catch {
    return defaults;
  }
}

export function getAecEnabled(): boolean {
  return read().aecEnabled;
}

function update(patch: Partial<ReturnType<typeof read>>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      // Read the shared record before writing so another window's latest choice
      // is preserved even before its storage event reaches this window.
      workspaceLocalStorage.setItem(STORAGE_KEY, JSON.stringify({ ...read(), ...patch }));
    }
  } catch {
    // Opaque test origins may forbid Storage; notify in-memory subscribers anyway.
  }
  listeners.forEach((listener) => listener());
}

export function setAecEnabled(value: boolean): void {
  update({ aecEnabled: value });
}

export function getDictationInputLanguage(): string {
  return read().inputLanguage;
}

export function setDictationInputLanguage(inputLanguage: string): void {
  if (!LANGUAGES.includes(inputLanguage)) throw new Error('Unknown input language');
  update({ inputLanguage });
}

export function useDictationInputLanguage(): string {
  return useSyncExternalStore(subscribe, getDictationInputLanguage, () => 'Auto');
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAecEnabled(): boolean {
  return useSyncExternalStore(subscribe, getAecEnabled, () => false);
}
