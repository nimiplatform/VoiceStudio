import { getNimiShell } from '@nimiplatform/app-shell';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { ModelFamily } from './model-family';

const slotForFamily = {
  tts: 'speech',
  asr: 'transcribe',
  dictation: 'transcribe',
  diarisation: 'transcribe',
  translation: 'text',
  llm: 'text',
} as const satisfies Record<ModelFamily, string>;

export function NimiSettings({ family }: { family?: ModelFamily }) {
  const { t } = useTranslation();

  return (
    <section className="space-y-3 p-4">
      <p className="text-sm text-muted-foreground">{t('nimi.configuration_description')}</p>
      <Button
        type="button"
        variant="outline"
        onClick={() => getNimiShell()?.openModelDrawer(family && slotForFamily[family])}
      >
        {t('nimi.configuration')}
      </Button>
    </section>
  );
}
