import { forwardRef, useEffect, useImperativeHandle, useRef, type ComponentProps, type ElementType } from 'react';
import { isAndroidWorkspace, registerWorkspaceInput, workspaceUiMessage } from '@/lib/web-connection';

type Props = ComponentProps<'input'> & { workspaceKey: string; renderInput?: ElementType };
/** Keeps the original input and change handler; Android chooses files in the identity document. */
export const WorkspaceFileInput = forwardRef<HTMLInputElement, Props>(function WorkspaceFileInput(
  { workspaceKey, renderInput: Input = 'input', onClick, ...props }, forwarded,
) {
  const element = useRef<HTMLInputElement>(null);
  useImperativeHandle(forwarded, () => element.current!);
  const key = location.hash + ':' + workspaceKey;
  useEffect(() => {
    if (!isAndroidWorkspace()) return;
    return registerWorkspaceInput(key, !props.disabled, (chosen) => {
      const input = element.current;
      if (!input || input.disabled) throw new Error('The original file input is no longer available');
      const transfer = new DataTransfer();
      for (const file of chosen) transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }, [key, props.disabled]);
  return <Input {...props} ref={element} onClick={(event: React.MouseEvent<HTMLInputElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || !isAndroidWorkspace()) return;
    event.preventDefault();
    workspaceUiMessage({ type: 'pick-files', intent: { key, accept: props.accept || '', multiple: !!props.multiple, route: location.hash } });
  }} />;
});
