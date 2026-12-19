import 'axios';

declare module 'axios' {
  export interface AxiosRequestConfig {
    _silent?: boolean;
    _skipWakeup?: boolean;
    _wakeupRetried?: boolean;
  }

  export interface InternalAxiosRequestConfig {
    _silent?: boolean;
    _skipWakeup?: boolean;
    _wakeupRetried?: boolean;
    _retry?: boolean;
    _retryCount?: number;
    _wakeupTimer?: ReturnType<typeof setTimeout>;
  }
}
