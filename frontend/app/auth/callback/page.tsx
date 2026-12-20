'use client';

import { useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../../context/AuthContext';
import { consumePostLoginRedirect } from '@/lib/post-login-redirect';
import api, { setCsrfToken } from '@/lib/api';

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { checkAuth } = useAuth();
  const handledRef = useRef(false);

  useEffect(() => {
    // Run once; checkAuth updates context and would otherwise re-trigger this effect.
    if (handledRef.current) return;
    handledRef.current = true;

    // The backend redirects here with a short-lived one-time code, never the token itself.
    const code = searchParams.get('code');
    if (!code) {
      router.replace('/login?error=missing_token');
      return;
    }

    api
      // The backend stores the session in an httpOnly cookie; the page only keeps the CSRF token.
      .post<{ csrfToken: string }>('/auth/exchange', { code })
      .then(({ data }) => {
        setCsrfToken(data.csrfToken);
        return checkAuth();
      })
      .catch(() => false)
      .then((ok) => {
        // replace() keeps the code URL out of the back-button history.
        router.replace(ok ? consumePostLoginRedirect() : '/login?error=session_failed');
      });
  }, [searchParams, checkAuth, router]);

  return null;
}

export default function AuthCallback() {
  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}
    >
      <CircularProgress />
      <Typography color="text.secondary">Signing you in…</Typography>
      <Suspense fallback={null}>
        <CallbackContent />
      </Suspense>
    </Box>
  );
}
