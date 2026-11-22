import { BASE_URL } from '../config';
import { stashPreviewToken } from '../player/session';
import { adminApi } from './api';

/**
 * Opens the real player app in a new tab, signed in as a hidden preview player
 * pinned to `stageId`. Drafts work too. Nothing done there touches real players.
 */
export async function openPreview(stageId: string) {
  // Open synchronously (popup blockers), then point it at the preview.
  const tab = window.open('about:blank', '_blank');
  try {
    const { token } = await adminApi.previewSession(stageId);
    const nonce = stashPreviewToken(token);
    const url = `${BASE_URL}?preview=${nonce}`;
    if (tab) tab.location.href = url;
    else window.open(url, '_blank');
  } catch (err) {
    tab?.close();
    throw err;
  }
}
