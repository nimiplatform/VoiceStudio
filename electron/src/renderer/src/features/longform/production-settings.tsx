import { useState } from 'react';
import { SlidersHorizontalIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { DEFAULT_OVERRIDES, type Overrides } from '@shared/utils/longformOverrides';
import { SettingsSection } from './settings-section';
import { JoinControls } from './join-controls';

export function ProductionSettings({
  value,
  disabled,
  onChange,
}: {
  value: Overrides;
  disabled: boolean;
  onChange: (value: Overrides) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <SettingsSection
      title={t('audiobook.expressive')}
      icon={SlidersHorizontalIcon}
      open={open}
      onToggle={setOpen}
    >
      <label className="flex items-center justify-between gap-2 text-xs">
        {t('clone.postprocess')}
        <Switch
          aria-label={t('clone.postprocess')}
          disabled={disabled}
          checked={value.postprocess ?? true}
          onCheckedChange={(postprocess) => onChange({ ...value, postprocess })}
        />
      </label>
      <label
        className="flex items-center justify-between gap-2 text-xs"
        title={t('audiobook.vary_repeats_help')}
      >
        {t('audiobook.vary_repeats')}
        <Switch
          aria-label={t('audiobook.vary_repeats')}
          disabled={disabled}
          checked={value.varyRepeats}
          onCheckedChange={(varyRepeats) => onChange({ ...value, varyRepeats })}
        />
      </label>
      <JoinControls value={value} disabled={disabled} onChange={onChange} />
      <Button
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => onChange({ ...DEFAULT_OVERRIDES })}
      >
        {t('audiobook.reset')}
      </Button>
    </SettingsSection>
  );
}
