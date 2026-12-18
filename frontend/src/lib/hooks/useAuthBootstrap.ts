import { useEffect } from 'react';
import { api } from '../api';
import { useAuthStore } from '../stores/authStore';

let bootstrapPromise: Promise<void> | null = null;

/**
 * Executa a restauração silenciosa da sessão uma única vez na inicialização da SPA
 * via cookie HttpOnly de refresh, protegida contra execuções duplicadas do React.StrictMode.
 */
function runAuthBootstrap(): Promise<void> {
  if (bootstrapPromise) {
    return bootstrapPromise;
  }

  const { accessToken, setAuth, setBootstrapping, logout } =
    useAuthStore.getState();

  if (accessToken) {
    setBootstrapping(false);
    return Promise.resolve();
  }

  bootstrapPromise = api
    .post('/auth/refresh', undefined, {
      headers: { 'X-Silent-Request': 'true' },
    })
    .then(response => {
      const { user, accessToken: newAccessToken } = response.data ?? {};
      if (user && newAccessToken) {
        setAuth(user, newAccessToken);
      } else {
        logout();
      }
    })
    .catch(() => {
      logout();
    })
    .finally(() => {
      useAuthStore.getState().setBootstrapping(false);
    });

  return bootstrapPromise;
}

export function useAuthBootstrap(): void {
  useEffect(() => {
    void runAuthBootstrap();
  }, []);
}
