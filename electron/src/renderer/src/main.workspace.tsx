import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { bindBrowserWorkspaceStorage } from '../../../../frontend/src/utils/browserWorkspaceStorage';
import { bindWebWorkspace } from './lib/web-connection';
import { installBusinessFetch } from './lib/web-business-transport';
import '@fontsource-variable/inter';
import './styles/globals.css';
import './i18n';
import './hooks/use-appearance';
import './styles/web.css';

document.body.classList.add('voicestudio-web-workspace');
let bound = false;
window.addEventListener('message', (event) => {
  if (
    bound ||
    event.origin !== location.origin ||
    event.source !== parent ||
    event.data?.type !== 'voicestudio-workspace-connect' ||
    !event.ports[0]
  )
    return;
  bindBrowserWorkspaceStorage(event.data.storageNamespace);
  bound = true;
  if (typeof event.data.drafts?.route === 'string' && event.data.drafts.route.startsWith('#/'))
    location.hash = event.data.drafts.route;
  bindWebWorkspace(event.ports[0], event.data.kind, event.data.drafts);
  installBusinessFetch();
  void import('./app').then(({ App }) =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  );
});
parent.postMessage('voicestudio-workspace-ready', location.origin);
