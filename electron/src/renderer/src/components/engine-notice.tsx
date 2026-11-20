import { Link } from '@tanstack/react-router';
import { LoaderCircleIcon, TriangleAlertIcon, WrenchIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, buttonVariants } from '@/components/ui/button';
import { useTtsReadiness } from '@/hooks/use-tts-readiness';
import { cn } from '@/lib/utils';

export interface EngineSetup {
  blocked: boolean;
  busy: boolean;
  install: null;
  fix: () => void | Promise<void>;
}

export function useEngineSetup(operation = 'tts'): EngineSetup {
  const blocker = useTtsReadiness(operation);
  return {
    blocked: blocker === 'engine',
    busy: false,
    install: null,
    fix: () => {
      window.location.hash = '#/settings/models';
    },
  };
}

export function EngineSetupButton({
  setup,
  primary = false,
  className,
}: {
  setup: EngineSetup;
  primary?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const working = setup.busy || Boolean(setup.install);
  return (
    <Button
      type="button"
      size={primary ? 'lg' : 'sm'}
      className={className}
      disabled={working}
      aria-busy={working || undefined}
      onClick={() => void setup.fix()}
    >
      {working ? (
        <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" />
      ) : (
        <WrenchIcon />
      )}
      <span className="truncate">{t('engines.set_up')}</span>
    </Button>
  );
}

export function EngineSetupStatus({ id }: { setup: EngineSetup; id?: string }) {
  const { t } = useTranslation();
  return (
    <div id={id} className="mb-2.5 space-y-2 px-1">
      <p role="status" className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
        <TriangleAlertIcon aria-hidden="true" className="size-3.5 shrink-0 text-warning" />
        <span className="min-w-0 truncate">{t('engines.none_ready_title')}</span>
      </p>
    </div>
  );
}

export function SetUpLink({
  family = 'tts',
  className,
}: {
  family?: 'tts' | 'asr' | 'dictation' | 'translation' | 'diarisation' | 'llm';
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <Link
      to="/settings/models/$family"
      params={{ family }}
      className={cn(buttonVariants({ size: 'sm' }), 'shrink-0', className)}
    >
      <WrenchIcon />
      {t('engines.set_up')}
    </Link>
  );
}

export function EngineSetupNotice({
  setup,
  compact = false,
  className,
}: {
  setup: EngineSetup;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  if (!setup.blocked) return null;
  return (
    <div
      role="status"
      className={cn(compact ? 'text-xs' : 'rounded-lg border p-3 text-sm', className)}
    >
      <Link to="/settings/models" className="underline">
        {t('nimi.configuration')}
      </Link>
      {!compact && <p>{t('nimi.configuration_description')}</p>}
    </div>
  );
}

export function EngineNotice({
  operation = 'tts',
  requireLocal = false,
  compact = false,
  className,
}: {
  operation?: string;
  requireLocal?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const blocked = useTtsReadiness(operation, requireLocal);
  if (!blocked) return null;
  return (
    <div
      role="status"
      className={cn(compact ? 'text-xs' : 'rounded-lg border p-3 text-sm', className)}
    >
      <Link to="/settings/models" className="underline">
        {t('nimi.configuration')}
      </Link>
      {!compact && <p>{t('nimi.configuration_description')}</p>}
    </div>
  );
}
