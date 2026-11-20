import { WorkspaceSidebar } from './workspace-sidebar';
import { ContextSidebar } from './context-sidebar';
import { CommandPalette } from '@/components/command-palette';
import { Outlet, useRouterState } from '@tanstack/react-router';
import { BackendGate } from '../backend-gate';
import { isMac } from '../bridge';
import { cn } from '@/lib/utils';
import { NowPlayingDock } from '@/components/now-playing-dock';

export function AppShell() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const shellOnly = pathname.startsWith('/settings') || pathname === '/pro';
  const macWorkspace = isMac() && !pathname.startsWith('/settings');
  const SettingsWorkspace = pathname === '/settings/openapi' ? 'div' : 'main';
  return (
    <div
      className={cn(
        'app-surface relative flex h-full flex-col bg-background text-foreground',
        macWorkspace && 'macos-notification-safe-area',
      )}
    >
      <div className="flex min-h-0 flex-1">
        {shellOnly ? (
          <>
            <CommandPalette />
            <WorkspaceSidebar />
            <SettingsWorkspace
              data-slot="workspace-content"
              role={pathname === '/settings/openapi' ? 'main' : undefined}
              className="@container relative flex min-w-0 flex-1 flex-col overflow-hidden"
            >
              <div className="min-h-0 flex-1 overflow-hidden">
                <Outlet />
              </div>
            </SettingsWorkspace>
          </>
        ) : (
          <BackendGate>
            <CommandPalette />
            <WorkspaceSidebar />
            <ContextSidebar />
            <main
              data-slot="workspace-content"
              className="@container relative flex min-w-0 flex-1 flex-col overflow-hidden"
            >
              <div className="min-h-0 flex-1 overflow-hidden">
                <Outlet />
              </div>
            </main>
          </BackendGate>
        )}
      </div>
      <NowPlayingDock />
    </div>
  );
}
