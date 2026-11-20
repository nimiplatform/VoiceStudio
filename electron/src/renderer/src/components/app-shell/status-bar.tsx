import type { ReactNode } from 'react';
import { isWebWorkspace, readWebWorkspace } from '@/lib/web-connection';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getNimiClient } from '@/lib/nimi-client';

export function StatusBar({
  compact = false,
  inline = false,
  footerLeading,
}: {
  compact?: boolean;
  inline?: boolean;
  footerLeading?: ReactNode;
}) {
  const { t } = useTranslation();
  const session = useQuery({
    queryKey: ['nimi-session'],
    queryFn: () =>
      isWebWorkspace
        ? readWebWorkspace().then((value) => ({
            sessionBound: value.stage === 'ready',
            actionHint: t('nimi.web_workspace'),
          }))
        : getNimiClient().auth.status(),
    refetchInterval: 15000,
  });
  return (
    <div
      className={
        compact
          ? inline
            ? 'px-1 py-1 text-[10px]'
            : 'border-t px-1 py-2 text-[10px]'
          : 'border-t p-3 text-xs'
      }
      role="status"
    >
      <div className={footerLeading ? 'flex items-center justify-between gap-2' : undefined}>
        {footerLeading}
        <Link
          to="/settings/models"
          title={t('nimi.configuration')}
          className={
            compact
              ? 'flex min-h-10 flex-col items-center justify-center gap-1'
              : 'flex items-center gap-2'
          }
        >
          <span
            className={
              'size-2 shrink-0 rounded-full ' +
              (session.data?.sessionBound ? 'bg-green-500' : 'bg-amber-500')
            }
          />
          {compact ? 'Nimi' : t('nimi.configuration')}
        </Link>
      </div>
      {!compact && !session.data?.sessionBound && (
        <p className="mt-2 break-words">{session.data?.actionHint || session.error?.message}</p>
      )}
    </div>
  );
}
