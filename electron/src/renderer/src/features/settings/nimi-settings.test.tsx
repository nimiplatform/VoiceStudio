import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const openModelDrawer = vi.hoisted(() => vi.fn());

vi.mock('@nimiplatform/app-shell', () => ({
  getNimiShell: () => ({ openModelDrawer }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));

import { NimiSettings } from './nimi-settings';

afterEach(() => {
  cleanup();
  openModelDrawer.mockReset();
});

it('renders app-shell status pill, all five declared model pills, and opens the model drawer', () => {
  const { container } = render(<NimiSettings />);

  expect(container.querySelector('nimi-status-pill')).toBeInTheDocument();

  const pills = [...container.querySelectorAll('nimi-model-pill')].map((el) =>
    el.getAttribute('slot-id'),
  );
  expect(pills).toEqual(['speech', 'transcribe', 'voice', 'text', 'separate']);

  fireEvent.click(screen.getByRole('button', { name: 'nimi.configuration' }));
  expect(openModelDrawer).toHaveBeenCalledWith('speech');
});
