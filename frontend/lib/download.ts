import api from './api';

/** Reads the file name from a Content-Disposition header, handling RFC 5987 and URI-encoded names. */
export function parseContentDispositionFileName(header: string | undefined | null): string | null {
  if (!header) return null;

  const extended = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(header);
  const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(header);
  const raw = extended?.[1] ?? plain?.[2] ?? plain?.[1];
  if (!raw) return null;

  const trimmed = raw.trim().replace(/^"|"$/g, '');
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

export function saveBlob(blob: Blob, fileName: string): void {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before releasing the object URL.
  window.setTimeout(() => window.URL.revokeObjectURL(url), 10_000);
}

/**
 * Downloads a single file through the authenticated API client.
 * A plain window.open() cannot send the Authorization header, so it would be rejected by the backend.
 */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const response = await api.get<Blob>('/files/download', {
    params: { path },
    responseType: 'blob',
  });
  const fileName = parseContentDispositionFileName(response.headers['content-disposition']) ?? fallbackName;
  saveBlob(response.data, fileName);
}

export async function downloadAsZip(paths: string[]): Promise<void> {
  const response = await api.post<Blob>('/files/download-multiple', { paths }, { responseType: 'blob' });
  const fileName =
    parseContentDispositionFileName(response.headers['content-disposition']) ?? `download_${Date.now()}.zip`;
  saveBlob(response.data, fileName);
}
