import { createHashHistory, createRouter } from '@tanstack/react-router';
import { routeTree } from './routes';
import { ErrorRecovery } from './components/error-boundary';
import { isAndroidWorkspace, workspaceUiMessage } from './lib/web-connection';

// Hash history: production loads from app://voicestudio/index.html, where a
// path-based history would resolve routes against the custom scheme.
export const router = createRouter({
  routeTree,
  history: createHashHistory(),
  defaultPreload: 'intent',
  defaultPreloadDelay: 50,
  defaultErrorComponent: ErrorRecovery,
  scrollRestoration: false,
});

// TanStack uses pushState for hash navigation; native hashchange alone misses it.
// Retain only the UI route under the current identity/PC, never an SDK scope.
router.subscribe('onResolved', () => {
  if (isAndroidWorkspace()) workspaceUiMessage({ type: 'draft', key: 'route', value: location.hash });
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
