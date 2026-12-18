import axios from 'axios';

const api = axios.create({
  baseURL: (process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000') + '/api',
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// When a signed-in session expires, send the user back to sign in (and return them here afterwards)
// instead of leaving every view showing a generic 401 error.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      typeof window !== 'undefined' &&
      error?.response?.status === 401 &&
      error?.config?.headers?.Authorization &&
      !window.location.pathname.startsWith('/login') &&
      !window.location.pathname.startsWith('/auth/')
    ) {
      localStorage.removeItem('accessToken');
      const redirect = `${window.location.pathname}${window.location.search}`;
      window.location.assign(`/login?error=session_expired&redirect=${encodeURIComponent(redirect)}`);
    }
    return Promise.reject(error);
  },
);

export default api;
