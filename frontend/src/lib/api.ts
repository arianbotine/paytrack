import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import {
  setupAuthInterceptor,
  setupRefreshInterceptor,
  setupServerWakeupInterceptor,
} from './api/interceptors';
import './api/types';
import { useUIStore } from './stores/uiStore';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export const api = axios.create({
  baseURL: `${API_URL}/api`,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

setupAuthInterceptor(api);
setupRefreshInterceptor(api);
setupServerWakeupInterceptor(api);

api.interceptors.request.use(
  config => {
    if (['post', 'put', 'patch'].includes(config.method?.toLowerCase() || '')) {
      if (!config._wakeupRetried || !config.headers['idempotency-key']) {
        let idempotencyKey = (globalThis as any).__IDEMPOTENCY_KEY__;

        if (!idempotencyKey) {
          idempotencyKey = uuidv4();
        }

        config.headers['idempotency-key'] = idempotencyKey;

        if (!(globalThis as any).__IDEMPOTENCY_KEY_MANUAL__) {
          delete (globalThis as any).__IDEMPOTENCY_KEY__;
        }
      }
    }

    return config;
  },
  error => Promise.reject(error)
);

api.interceptors.response.use(
  response => response,
  error => {
    const status = error.response?.status;
    const message =
      error.response?.data?.message || 'Erro ao processar requisição';

    const isSilentRequest = Boolean(error.config?._silent);
    const isInteractiveOverbookConfirmation =
      status === 422 && error.response?.data?.code === 'OUTSIDE_AVAILABILITY';

    const isColdServer =
      (!error.response &&
        (error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED')) ||
      [502, 503, 504].includes(status);

    if (
      status !== 401 &&
      !isColdServer &&
      !isSilentRequest &&
      !isInteractiveOverbookConfirmation
    ) {
      const errorMessage = Array.isArray(message) ? message[0] : message;
      useUIStore.getState().showNotification(errorMessage, 'error');
    }

    throw error;
  }
);

export default api;
