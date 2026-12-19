'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import GoogleIcon from '@mui/icons-material/Google';
import StorageIcon from '@mui/icons-material/Storage';
import { rememberPostLoginRedirect } from '@/lib/post-login-redirect';

const ERROR_MESSAGES: Record<string, string> = {
  banned: '이 계정은 접근이 차단되었습니다. 관리자에게 문의하세요.',
  missing_token: 'Sign-in did not complete. Please try again.',
  session_failed: 'We could not load your account after sign-in. Please try again.',
  session_expired: 'Your session has expired. Please sign in again.',
};

function LoginContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');
  const redirect = searchParams.get('redirect');

  const handleLogin = () => {
    rememberPostLoginRedirect(redirect);
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';
    window.location.href = `${backendUrl}/api/auth/google`;
  };

  return (
    <Paper variant="outlined" sx={{ width: '100%', maxWidth: 400, p: { xs: 3, sm: 5 }, borderRadius: 3, textAlign: 'center' }}>
      <StorageIcon color="primary" sx={{ fontSize: 48, mb: 1 }} />
      <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
        Web NAS
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 3 }}>
        Sign in to browse, upload and download your files.
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 3, textAlign: 'left' }}>
          {ERROR_MESSAGES[error] ?? 'Sign-in failed. Please try again.'}
        </Alert>
      )}

      <Button variant="contained" size="large" fullWidth startIcon={<GoogleIcon />} onClick={handleLogin}>
        Continue with Google
      </Button>
    </Paper>
  );
}

export default function LoginPage() {
  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
        bgcolor: 'background.default',
      }}
    >
      <Suspense fallback={<CircularProgress />}>
        <LoginContent />
      </Suspense>
    </Box>
  );
}
