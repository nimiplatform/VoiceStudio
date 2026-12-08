import { getNimiShell } from '@nimiplatform/app-shell';
import { isAndroidWorkspace } from './web-connection';
import { getBridge } from '@/components/bridge';
import { saveNativeData } from '@/lib/native-save';

export async function saveLocalFile(
  blob: Blob,
  suggestedName: string,
): Promise<{ canceled: boolean; path?: string; bytesWritten?: number }> {
  if (isAndroidWorkspace()) {
    const { deliverAndroidFile } = await import('./android-download');
    const signal = getNimiShell()?.scope?.signal ?? new AbortController().signal;
    return deliverAndroidFile(blob, suggestedName, signal);
  }
  if (getBridge()) {
    const saved = await saveNativeData({
      data: new Uint8Array(await blob.arrayBuffer()),
      suggestedName,
    });
    if (saved) return saved;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = suggestedName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { canceled: false };
}
