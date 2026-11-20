import { isAndroidWorkspace, webBusinessCall } from './web-connection';
import { getBridge } from '@/components/bridge';

export async function saveLocalFile(blob: Blob, suggestedName: string) {
  if (isAndroidWorkspace()) return webBusinessCall<{ canceled: boolean; path?: string }>('client.download', { blob, name: suggestedName });
  const bridge = getBridge();
  if (bridge) {
    return bridge.files.saveData({
      data: new Uint8Array(await blob.arrayBuffer()),
      suggestedName,
    });
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = suggestedName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { canceled: false };
}
