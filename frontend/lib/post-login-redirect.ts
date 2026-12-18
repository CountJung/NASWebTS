const KEY = 'naswebts.postLoginRedirect';

/** Only allow same-site relative paths, so a crafted ?redirect= cannot send users to another site. */
export function sanitizeRedirect(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  if (value.startsWith('/login') || value.startsWith('/auth/')) return '/';
  return value;
}

export function rememberPostLoginRedirect(value: string | null | undefined) {
  try {
    window.sessionStorage.setItem(KEY, sanitizeRedirect(value));
  } catch {
    // Ignore storage errors; the user will land on the home page instead.
  }
}

export function consumePostLoginRedirect(): string {
  try {
    const value = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return sanitizeRedirect(value);
  } catch {
    return '/';
  }
}
