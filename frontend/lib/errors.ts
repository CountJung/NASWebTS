/** Extracts a readable message from an Axios/Nest error. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { status?: number; data?: { message?: unknown } } }).response;
    const message = response?.data?.message;
    if (typeof message === 'string' && message) return message;
    if (Array.isArray(message) && message.length > 0) return message.join(', ');
    if (response?.status === 401) return 'Your session has expired. Please sign in again.';
    if (response?.status === 403) return 'You do not have permission to do this.';
    if (response?.status === 404) return 'The item could not be found. It may have been moved or deleted.';
  }

  if (error instanceof Error && error.message === 'Network Error') {
    return 'Cannot reach the server. Check that the backend is running.';
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
