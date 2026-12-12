import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DictationSetup } from './dictation-setup';

const openCenter = vi.hoisted(() => vi.fn());
vi.mock('@nimiplatform/app-shell', () => ({ getNimiShell: () => ({ openCenter }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('configures transcription in place and retries only when asked', () => {
  const ready = vi.fn();
  render(<DictationSetup onReady={ready} />);
  fireEvent.click(screen.getByRole('button', { name: 'nimi.configuration' }));
  expect(openCenter).toHaveBeenCalledWith({ section: 'models', slotId: 'transcribe' });
  expect(ready).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
  expect(ready).toHaveBeenCalledOnce();
});
