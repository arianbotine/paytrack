import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../stores/authStore';
import { serverWakeupCoordinator } from './serverWakeupCoordinator';
import './types';

function isColdServerError(error: unknown): boolean {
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

function clearWakeupTimer(config?: InternalAxiosRequestConfig): void {
  if (config?._wakeupTimer !== undefined) {
    clearTimeout(config._wakeupTimer);
    config._wakeupTimer = undefined;
  }
}

/**
 * Interceptor de autenticação que anexa o Bearer token quando disponível.
 */
export function setupAuthInterceptor(instance: AxiosInstance) {
  instance.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
      const accessToken = useAuthStore.getState().accessToken;
      if (accessToken && !config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${accessToken}`;
      }
      return config;
    },
    error => Promise.reject(error)
  );
}

/**
 * Interceptor de renovação automática de token em respostas `401`.
 */
export function setupRefreshInterceptor(instance: AxiosInstance) {
  let isRefreshing = false;
  let refreshPromise: Promise<any> | null = null;

  instance.interceptors.response.use(
    response => response,
    async error => {
      const originalRequest = error.config as
        InternalAxiosRequestConfig | undefined;

      if (
        error.response?.status !== 401 ||
        !originalRequest ||
        originalRequest._retry
      ) {
        throw error;
      }

      const requestUrl = originalRequest.url || '';
      const isPublicAuthRequest =
        requestUrl.includes('/auth/login') ||
        requestUrl.includes('/auth/google') ||
        requestUrl.includes('/auth/register');

      if (isPublicAuthRequest) {
        throw error;
      }

      const isSilentBootstrapRefresh =
        requestUrl.includes('/auth/refresh') &&
        Boolean(originalRequest._silent);

      if (isSilentBootstrapRefresh) {
        throw error;
      }

      const isRefreshRequest = requestUrl.includes('/auth/refresh');

      if (isRefreshRequest || !useAuthStore.getState().accessToken) {
        useAuthStore.getState().logout();
        if (globalThis.location.pathname !== '/login') {
          globalThis.location.href = '/login';
        }
        throw error;
      }

      const retryCount = (originalRequest._retryCount || 0) + 1;
      if (retryCount > 2) {
        useAuthStore.getState().logout();
        globalThis.location.href = '/login';
        throw error;
      }

      originalRequest._retry = true;
      originalRequest._retryCount = retryCount;

      if (isRefreshing && refreshPromise) {
        try {
          await refreshPromise;
          const newToken = useAuthStore.getState().accessToken;
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return instance(originalRequest);
        } catch {
          useAuthStore.getState().logout();
          globalThis.location.href = '/login';
          throw error;
        }
      }

      isRefreshing = true;
      refreshPromise = instance.post('/auth/refresh');

      try {
        const response = await refreshPromise;
        const { accessToken, user } = response.data;

        if (user) {
          useAuthStore.getState().setAuth(user, accessToken);
        } else {
          useAuthStore.getState().setAccessToken(accessToken);
        }

        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return instance(originalRequest);
      } catch (refreshError) {
        useAuthStore.getState().logout();
        globalThis.location.href = '/login';
        throw refreshError;
      } finally {
        isRefreshing = false;
        refreshPromise = null;
      }
    }
  );
}

/**
 * Interceptor de detecção proativa e recuperação automática de cold start.
 *
 * Agenda um timer proativo por requisição elegível e delega falhas de rede/gateway
 * ao `serverWakeupCoordinator`, reexecutando cada requisição uma única vez após recuperação.
 */
export function setupServerWakeupInterceptor(instance: AxiosInstance) {
  instance.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
      clearWakeupTimer(config);

      if (!config._skipWakeup) {
        const thresholdMs = serverWakeupCoordinator.getProactiveThresholdMs();
        config._wakeupTimer = setTimeout(() => {
          config._wakeupTimer = undefined;
          void serverWakeupCoordinator.handleSlowRequest();
        }, thresholdMs);
      }

      return config;
    },
    error => Promise.reject(error)
  );

  instance.interceptors.response.use(
    response => {
      clearWakeupTimer(response.config);
      if (!response.config._skipWakeup) {
        serverWakeupCoordinator.notifyServerResponsive();
      }
      return response;
    },
    async error => {
      const originalRequest = axios.isAxiosError(error)
        ? error.config
        : undefined;

      clearWakeupTimer(originalRequest);

      if (!originalRequest || originalRequest._skipWakeup) {
        throw error;
      }

      if (isColdServerError(error) && !originalRequest._wakeupRetried) {
        const recovered = await serverWakeupCoordinator.handleColdServerError();
        if (recovered) {
          originalRequest._wakeupRetried = true;
          return instance(originalRequest);
        }
      } else if (
        axios.isAxiosError(error) &&
        error.response &&
        ![502, 503, 504].includes(error.response.status)
      ) {
        serverWakeupCoordinator.notifyServerResponsive();
      }

      throw error;
    }
  );
}
