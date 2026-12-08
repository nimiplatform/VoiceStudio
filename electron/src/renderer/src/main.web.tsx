import { mountRemoteShellFrame } from './remote-shell-frame';

const dispose = mountRemoteShellFrame('web');
if (import.meta.hot) {
  import.meta.hot.dispose(dispose);
}
