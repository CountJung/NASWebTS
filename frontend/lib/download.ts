import api from './api';

const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000').replace(/\/+$/, '');

/**
 * Starts a browser-native download.
 *
 * The signed-in API call asks the backend for a one-time link (valid for one minute, for these paths only),
 * then the browser downloads from that link directly. The file is streamed to disk by the browser's own
 * download manager, so large NAS files no longer have to fit in page memory the way a blob download did,
 * and the browser shows its normal progress bar.
 */
async function startDownload(paths: string[]): Promise<void> {
  const { data } = await api.post<{ url: string }>('/files/download-ticket', { paths });
  const link = document.createElement('a');
  link.href = `${BACKEND_URL}${data.url}`;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** Downloads one file. */
export function downloadFile(path: string): Promise<void> {
  return startDownload([path]);
}

/** Downloads folders or several items as one ZIP file. */
export function downloadAsZip(paths: string[]): Promise<void> {
  return startDownload(paths);
}
