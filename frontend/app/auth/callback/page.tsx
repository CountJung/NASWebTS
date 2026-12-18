'use client';

import { useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../../context/AuthContext';
import { consumePostLoginRedirect } from '@/lib/post-login-redirect';

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { checkAuth } = useAuth();
  const handledRef = useRef(false);

  useEffect(() => {
    // Run once; checkAuth updates context and would otherwise re-trigger this effect.
    if (handledRef.current) return;
    handledRef.current = true;

    const token = searchParams.get('token');
    if (!token) {
      router.replace('/login?error=missing_token');
      return;
    }

    localStorage.setItem('accessToken', token);
    // replace() keeps the token URL out of the back-button history.
    checkAuth().then((ok) => {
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
