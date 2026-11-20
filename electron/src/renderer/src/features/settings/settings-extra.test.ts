import { expect, it } from 'vitest';

import { extraSettingsFor } from './settings-page';

it('never lists upstream VoiceStudio Cloud Account settings in Nimi builds', () => {
  expect(extraSettingsFor(false).some((item) => item.to === '/settings/account')).toBe(false);
  expect(extraSettingsFor(true).some((item) => item.to === '/settings/account')).toBe(false);
});
