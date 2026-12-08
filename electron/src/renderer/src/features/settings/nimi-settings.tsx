import { getNimiShell } from '@nimiplatform/app-shell';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export function NimiSettings() {
  const { t } = useTranslation();

  return (
    <section className="space-y-6 p-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">{t('nimi.configuration')}</h2>
          <p className="text-sm text-muted-foreground">{t('nimi.configuration_description')}</p>
        </div>
        <div className="flex items-center gap-3">
          <nimi-status-pill variant="pill" align="start" />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => getNimiShell()?.openModelDrawer('speech')}
          >
            {t('nimi.configuration')}
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <div className="min-w-0">
            <div className="text-sm font-medium">Speech synthesis</div>
            <div className="text-xs text-muted-foreground">audio.synthesize</div>
          </div>
          <nimi-model-pill slot-id="speech" />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <div className="min-w-0">
            <div className="text-sm font-medium">Speech transcription</div>
            <div className="text-xs text-muted-foreground">audio.transcribe</div>
          </div>
          <nimi-model-pill slot-id="transcribe" />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <div className="min-w-0">
            <div className="text-sm font-medium">Voice cloning</div>
            <div className="text-xs text-muted-foreground">voice.create</div>
          </div>
          <nimi-model-pill slot-id="voice" />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <div className="min-w-0">
            <div className="text-sm font-medium">Translation &amp; editing</div>
            <div className="text-xs text-muted-foreground">text.generate</div>
          </div>
          <nimi-model-pill slot-id="text" />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <div className="min-w-0">
            <div className="text-sm font-medium">Audio separation</div>
            <div className="text-xs text-muted-foreground">audio.separate</div>
          </div>
          <nimi-model-pill slot-id="separate" />
        </div>
      </div>
    </section>
  );
}
