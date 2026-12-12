import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const openCenter = vi.hoisted(() => vi.fn());

vi.mock('@nimiplatform/app-shell', () => ({
  getNimiShell: () => ({ openCenter }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));

import { NimiSettings } from './nimi-settings';

afterEach(() => {
  cleanup();
  openCenter.mockReset();
});

it.each([
  ['asr', 'transcribe'],
  ['dictation', 'transcribe'],
  ['diarisation', 'transcribe'],
  ['tts', 'speech'],
  ['translation', 'text'],
  ['llm', 'text'],
  [undefined, undefined],
] as const)('opens the shell for the requested %s task', (family, slotId) => {
  const { container } = render(<NimiSettings family={family} />);

  expect(container.querySelector('nimi-status-pill')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'nimi.configuration' }));
  expect(openCenter.mock.calls).toStrictEqual([
    [slotId ? { section: 'models', slotId } : { section: 'models' }],
  ]);
});
