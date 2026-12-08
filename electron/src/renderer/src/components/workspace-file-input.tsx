import { forwardRef, useImperativeHandle, useRef, useSyncExternalStore, type ComponentProps, type ElementType } from 'react';
import { subscribeWorkspaceConnection, workspaceConnected } from '@/lib/web-connection';

type Props = ComponentProps<'input'> & { workspaceKey: string; renderInput?: ElementType };

/** Preserves the native file input and disables uploads while the remote PC workspace is disconnected. */
export const WorkspaceFileInput = forwardRef<HTMLInputElement, Props>(function WorkspaceFileInput(
  { workspaceKey: _workspaceKey, renderInput: Input = 'input', ...props },
  forwarded,
) {
  const connected = useSyncExternalStore(subscribeWorkspaceConnection, workspaceConnected);
  const element = useRef<HTMLInputElement>(null);
  useImperativeHandle(forwarded, () => element.current!);
  return <Input {...props} disabled={!connected || props.disabled} ref={element} />;
});
