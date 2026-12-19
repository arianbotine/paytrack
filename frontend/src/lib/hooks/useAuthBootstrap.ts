import { useEffect } from 'react';
import axios from 'axios';
import { api } from '../api';
import { serverWakeupCoordinator } from '../api/serverWakeupCoordinator';
import { useAuthStore } from '../stores/authStore';

let bootstrapPromise: Promise<void> | null = null;
let recoveryListenerRegistered = false;

function isRecoverableBootstrapError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) {
    return false;
  }

  if (
    !error.response &&
    (error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED')
  ) {
    return true;
  }

  const status = error.response?.status;
  return status === 502 || status === 503 || status === 504;
}

/**
 * Executa a restauração silenciosa da sessão uma única vez na inicialização da SPA
 * via cookie HttpOnly de refresh, protegida contra execuções duplicadas do React.StrictMode.
 *
 * Em caso de indisponibilidade temporária do servidor, preserva o estado de bootstrap
 * para retomar automaticamente quando o coordenador sinalizar recuperação.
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
      _silent: true,
    })
    .then(response => {
      const { user, accessToken: newAccessToken } = response.data ?? {};
      if (user && newAccessToken) {
        setAuth(user, newAccessToken);
      } else {
        logout();
      }
      useAuthStore.getState().setBootstrapping(false);
    })
    .catch((error: unknown) => {
      if (
        isRecoverableBootstrapError(error) &&
        serverWakeupCoordinator.getStatus() !== 'idle'
      ) {
        bootstrapPromise = null;
        return;
      }

      logout();
      useAuthStore.getState().setBootstrapping(false);
    });

  return bootstrapPromise;
}

function ensureRecoveryListener(): void {
  if (recoveryListenerRegistered) {
    return;
  }

  recoveryListenerRegistered = true;
  serverWakeupCoordinator.onServerRecovered(() => {
    const { accessToken, isBootstrapping } = useAuthStore.getState();
    if (!accessToken && isBootstrapping) {
      void runAuthBootstrap();
    }
  });
}

export function useAuthBootstrap(): void {
  useEffect(() => {
    ensureRecoveryListener();
    void runAuthBootstrap();
  }, []);
}
