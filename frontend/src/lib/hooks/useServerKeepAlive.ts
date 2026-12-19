import { useEffect, useRef } from 'react';
import { useAuthStore, isAuthenticated } from '../stores/authStore';
import api from '../api';

const KEEP_ALIVE_INTERVAL = 5 * 60 * 1000;

let isKeepAliveInitialized = false;

/**
 * Mantém o servidor ativo com pings periódicos silenciosos ao `/health`
 * enquanto o usuário estiver autenticado, sem acionar fluxo de wakeup ou preflight CORS.
 */
export function useServerKeepAlive() {
  const authenticated = useAuthStore(isAuthenticated);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    const pingServer = async () => {
      try {
        await api.get('/health', {
          _silent: true,
          _skipWakeup: true,
        });

        console.debug('[Keep-Alive] Ping enviado ao servidor');
      } catch {
        console.debug('[Keep-Alive] Ping falhou (esperado se servidor frio)');
      }
    };

    if (authenticated) {
      if (!isKeepAliveInitialized) {
        void pingServer();

        intervalRef.current = globalThis.setInterval(
          pingServer,
          KEEP_ALIVE_INTERVAL
        );

        console.debug('[Keep-Alive] Iniciado - ping a cada 5 minutos');
        isKeepAliveInitialized = true;
      }
    } else if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
      console.debug('[Keep-Alive] Parado');
      isKeepAliveInitialized = false;
    }

    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [authenticated]);
}
