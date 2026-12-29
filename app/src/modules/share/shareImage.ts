import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import { Platform, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

/** Browsers can't share a picture by its address, so it goes as a file, or as a download where sharing files isn't possible. */
async function shareOnWeb(dataUri: string, name: string): Promise<'shared' | 'saved'> {
  const file = new File([await (await fetch(dataUri)).blob()], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      // Closing the share sheet is not an error. Anything else falls through to a download.
      if (e instanceof Error && e.name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}

/** Turns a view into a PNG and opens the share sheet. */
export async function shareView(ref: RefObject<View | null>, name: string): Promise<'shared' | 'saved' | 'unavailable'> {
  const web = Platform.OS === 'web';
  const uri = await captureRef(ref, { format: 'png', quality: 1, result: web ? 'data-uri' : 'tmpfile', width: 1080 });
  if (web) return shareOnWeb(uri, name);
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share card' });
  return 'shared';
}
