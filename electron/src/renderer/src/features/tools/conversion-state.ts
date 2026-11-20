import { Store } from '@tanstack/store';
import { useStore } from '@tanstack/react-store';
import type { ConvertResult } from '@/lib/api/convert';
import { isAndroidWorkspace, readWorkspaceDraft, workspaceUiMessage } from '@/lib/web-connection';
type Conversion = {
  file: File | null;
  voice: string;
  search: string;
  match: boolean;
  keepDelivery: boolean;
  language: string;
  result: ConvertResult | null;
};
const empty = (): Conversion => ({
  file: null,
  voice: '',
  search: '',
  match: true,
  keepDelivery: false,
  language: 'Auto',
  result: null,
});
const conversion = new Store<Conversion>({
  ...empty(),
  ...(isAndroidWorkspace() ? readWorkspaceDraft('conversion') : {}),
});
export const useConversion = () => useStore(conversion);
export function setConversion<K extends keyof Conversion>(key: K, value: Conversion[K]) {
  conversion.setState((current) => ({ ...current, [key]: value }));
  preserveDraft();
}
function preserveDraft() {
  if (!isAndroidWorkspace()) return;
  const { result: _result, ...draft } = conversion.state;
  workspaceUiMessage({ type: 'draft', key: 'conversion', value: draft });
}
export const clearConversion = () => { conversion.setState(empty); preserveDraft(); };
