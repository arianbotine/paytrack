import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google';
import { Box, CircularProgress, Typography, useTheme } from '@mui/material';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/stores/authStore';
import { saveLastUser } from '@/lib/lastUserStorage';

export const isGoogleAuthConfigured = Boolean(
  import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
);

interface GoogleSignInButtonProps {
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  disabled?: boolean;
  onError: (message: string) => void;
  onLoadingChange?: (loading: boolean) => void;
}

export function GoogleSignInButton({
  text = 'signin_with',
  disabled = false,
  onError,
  onLoadingChange,
}: Readonly<GoogleSignInButtonProps>) {
  const navigate = useNavigate();
  const theme = useTheme();
  const setAuth = useAuthStore(state => state.setAuth);
  const [submitting, setSubmitting] = useState(false);

  if (!isGoogleAuthConfigured) {
    return null;
  }

  const setLoadingState = (value: boolean) => {
    setSubmitting(value);
    onLoadingChange?.(value);
  };

  const handleSuccess = async (credentialResponse: CredentialResponse) => {
    const idToken = credentialResponse.credential;
    if (!idToken) {
      onError('Não foi possível obter a credencial do Google. Tente novamente.');
      return;
    }

    setLoadingState(true);
    onError('');

    try {
      const response = await api.post('/auth/google', { idToken });
      const { user, accessToken } = response.data;
      setAuth(user, accessToken);

      saveLastUser({
        email: user.email,
        name: user.name,
        organizationName: user.currentOrganization?.name,
      });

      if (user.currentOrganization) {
        navigate('/dashboard');
      } else if (user.availableOrganizations.length > 0) {
        navigate('/select-organization');
      } else if (user.isSystemAdmin) {
        navigate('/admin');
      } else {
        navigate('/select-organization');
      }
    } catch (err: any) {
      const message = err.response?.data?.message;
      onError(
        Array.isArray(message)
          ? message[0]
          : message || 'Não foi possível autenticar com o Google. Tente novamente.'
      );
    } finally {
      setLoadingState(false);
    }
  };

  const handleGoogleError = () => {
    onError('Não foi possível concluir a autenticação com o Google. Tente novamente.');
  };

  if (submitting) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1.5,
          minHeight: 40,
          mb: 1,
        }}
      >
        <CircularProgress size={20} />
        <Typography variant="body2" color="text.secondary">
          Autenticando com Google...
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'center',
        width: '100%',
        mb: 1,
        opacity: disabled ? 0.6 : 1,
        pointerEvents: disabled ? 'none' : 'auto',
      }}
    >
      <GoogleLogin
        onSuccess={credentialResponse => {
          void handleSuccess(credentialResponse);
        }}
        onError={handleGoogleError}
        ux_mode="popup"
        useOneTap={false}
        size="large"
        shape="rectangular"
        theme={theme.palette.mode === 'dark' ? 'filled_black' : 'outline'}
        text={text}
        width="336"
      />
    </Box>
  );
}
