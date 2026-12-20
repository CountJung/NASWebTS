import axios from 'axios';

/**
 * API client. The session lives in an httpOnly cookie set by the backend, so page scripts never
 * see the token; requests just send cookies (withCredentials).
 * Writes also carry the CSRF token, which the backend hands out at sign-in and via GET /auth/csrf.
 */
const api = axios.create({
  baseURL: (process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000') + '/api',
  withCredentials: true,
});

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  csrfToken = token;
}

const UNSAFE_METHODS = new Set(['post', 'put', 'patch', 'delete']);

if (typeof window !== 'undefined') {
  // Tokens from the old localStorage-based login are no longer used; remove them.
  try {
    window.localStorage.removeItem('accessToken');
  } catch {
    // Storage can be unavailable; nothing to clean up then.
  }
}

api.interceptors.request.use((config) => {
  if (csrfToken && UNSAFE_METHODS.has((config.method ?? 'get').toLowerCase())) {
    config.headers['X-CSRF-Token'] = csrfToken;
  }
  return config;
});

/** Requests whose 401 is handled by their caller (the sign-in check itself). */
const isAuthCheck = (url: string | undefined) =>
  !!url && (url.startsWith('/users/me') || url.startsWith('/auth/'));

// When a signed-in session expires, send the user back to sign in (and return them here afterwards)
// instead of leaving every view showing a generic 401 error.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      typeof window !== 'undefined' &&
      error?.response?.status === 401 &&
      !isAuthCheck(error?.config?.url) &&
      !window.location.pathname.startsWith('/login') &&
      !window.location.pathname.startsWith('/auth/')
    ) {
      csrfToken = null;
      const redirect = `${window.location.pathname}${window.location.search}`;
      window.location.assign(`/login?error=session_expired&redirect=${encodeURIComponent(redirect)}`);
    }
    return Promise.reject(error);
  },
);

export default api;
