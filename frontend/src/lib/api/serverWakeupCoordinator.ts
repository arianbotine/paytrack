import axios from 'axios';
import {
  useUIStore,
  type ServerWakeupState,
  type ServerWakeupStatus,
} from '../stores/uiStore';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export interface WakeupTimingConfig {
  proactiveThresholdMs: number;
  healthTimeoutMs: number;
  pollIntervalMs: number;
  maxWakeupDurationMs: number;
  readyDisplayDurationMs: number;
}

const DEFAULT_TIMING_CONFIG: WakeupTimingConfig = {
  proactiveThresholdMs: 3_500,
  healthTimeoutMs: 4_000,
  pollIntervalMs: 3_000,
  maxWakeupDurationMs: 120_000,
  readyDisplayDurationMs: 650,
};

type WakeupGlobal = typeof globalThis & {
  __PAYTRACK_WAKEUP_CONFIG__?: Partial<WakeupTimingConfig>;
};

type RecoveredCallback = () => void;

/**
 * Resolve os parâmetros de temporização do coordenador, permitindo sobrescritas
 * pontuais em ambiente de teste sem alterar os limites seguros de produção.
 */
function getTimingConfig(): WakeupTimingConfig {
  const overrides = (globalThis as WakeupGlobal).__PAYTRACK_WAKEUP_CONFIG__;
  if (!overrides) {
    return DEFAULT_TIMING_CONFIG;
  }

  return {
    ...DEFAULT_TIMING_CONFIG,
    ...overrides,
  };
}

function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') {
    return true;
  }
  return navigator.onLine;
}

const healthClient = axios.create({
  baseURL: `${API_URL}/api`,
  withCredentials: false,
});

/**
 * Coordenador único do ciclo de vida de conexão e cold start do backend.
 *
 * Mantém uma máquina de estados centralizada (`idle`, `waking`, `offline`, `ready`, `failed`),
 * deduplica sondas em `GET /api/health` sem headers customizados (evitando preflight CORS),
 * executa no máximo um loop de polling por vez e coordena a fila de requisições aguardando recuperação.
 */
class ServerWakeupCoordinator {
  private state: ServerWakeupState = {
    status: 'idle',
    startedAt: null,
    attempt: 0,
  };

  private inFlightProbe: Promise<boolean> | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private readyTimer: ReturnType<typeof setTimeout> | null = null;
  private waiters: Array<(recovered: boolean) => void> = [];
  private recoveredListeners = new Set<RecoveredCallback>();
  private networkListenersAttached = false;

  constructor() {
    this.attachNetworkListeners();
  }

  getStatus(): ServerWakeupStatus {
    return this.state.status;
  }

  getProactiveThresholdMs(): number {
    return getTimingConfig().proactiveThresholdMs;
  }

  /**
   * Registra um callback executado assim que o servidor volta a responder `200 OK`.
   *
   * @returns Função para cancelar o registro do listener.
   */
  onServerRecovered(callback: RecoveredCallback): () => void {
    this.recoveredListeners.add(callback);
    return () => {
      this.recoveredListeners.delete(callback);
    };
  }

  /**
   * Executa uma sonda única (`single-flight`) em `GET /api/health` sem headers customizados.
   */
  probeHealth(): Promise<boolean> {
    if (this.inFlightProbe) {
      return this.inFlightProbe;
    }

    const { healthTimeoutMs } = getTimingConfig();

    this.inFlightProbe = healthClient
      .get('/health', { timeout: healthTimeoutMs })
      .then(() => true)
      .catch(() => false)
      .finally(() => {
        this.inFlightProbe = null;
      });

    return this.inFlightProbe;
  }

  /**
   * Aguarda a recuperação do servidor. Resolve com `true` quando `/api/health`
   * responde `200 OK` ou `false` quando o tempo limite de reconexão expira.
   */
  waitForServerReady(): Promise<boolean> {
    if (this.state.status === 'ready') {
      return Promise.resolve(true);
    }

    return new Promise<boolean>(resolve => {
      this.waiters.push(resolve);
    });
  }

  /**
   * Acionado pelo timer proativo quando uma requisição em voo ultrapassa o limiar
   * sem resposta. Só abre o diálogo se a sonda `/api/health` falhar ou se o navegador estiver offline.
   */
  async handleSlowRequest(): Promise<void> {
    if (this.state.status !== 'idle') {
      return;
    }

    if (!isBrowserOnline()) {
      this.enterOffline();
      return;
    }

    const healthy = await this.probeHealth();
    if (healthy || this.state.status !== 'idle') {
      return;
    }

    if (!isBrowserOnline()) {
      this.enterOffline();
      return;
    }

    this.enterWaking();
  }

  /**
   * Acionado quando uma requisição falha com erro de rede, timeout ou gateway (`502`/`503`/`504`).
   *
   * @returns `true` se o servidor estava indisponível e voltou a responder (requisição deve ser reexecutada),
   * ou `false` se o servidor estava saudável ou o tempo limite de reconexão expirou.
   */
  async handleColdServerError(): Promise<boolean> {
    if (this.state.status === 'ready') {
      return true;
    }

    if (!isBrowserOnline()) {
      this.enterOffline();
      return this.waitForServerReady();
    }

    if (this.state.status === 'waking' || this.state.status === 'offline') {
      return this.waitForServerReady();
    }

    if (this.state.status === 'failed') {
      return false;
    }

    const healthy = await this.probeHealth();
    if (healthy) {
      return false;
    }

    if (!isBrowserOnline()) {
      this.enterOffline();
      return this.waitForServerReady();
    }

    this.enterWaking();
    return this.waitForServerReady();
  }

  /**
   * Sinaliza que uma requisição regular obteve resposta do backend, concluindo
   * imediatamente um ciclo `waking` em andamento sem aguardar o próximo tick do polling.
   */
  notifyServerResponsive(): void {
    if (this.state.status === 'waking') {
      this.markReady();
    }
  }

  /**
   * Reinicia manualmente o ciclo de reconexão a partir do estado `failed`.
   */
  async retryNow(): Promise<void> {
    if (!isBrowserOnline()) {
      this.enterOffline();
      return;
    }

    this.clearTimers();
    this.setState({
      status: 'waking',
      startedAt: Date.now(),
      attempt: 1,
    });

    const healthy = await this.probeHealth();
    if (this.state.status !== 'waking') {
      return;
    }

    if (healthy) {
      this.markReady();
      return;
    }

    if (!isBrowserOnline()) {
      this.enterOffline();
      return;
    }

    this.scheduleNextPoll();
  }

  private attachNetworkListeners(): void {
    if (this.networkListenersAttached || typeof window === 'undefined') {
      return;
    }

    this.networkListenersAttached = true;

    window.addEventListener('offline', () => {
      if (this.state.status === 'waking' || this.state.status === 'failed') {
        this.enterOffline();
      }
    });

    window.addEventListener('online', () => {
      if (this.state.status === 'offline') {
        void this.resumeFromOffline();
      }
    });
  }

  private async resumeFromOffline(): Promise<void> {
    this.clearTimers();
    this.setState({
      status: 'waking',
      startedAt: Date.now(),
      attempt: 1,
    });

    const healthy = await this.probeHealth();
    if (this.state.status !== 'waking') {
      return;
    }

    if (healthy) {
      this.markReady();
      return;
    }

    if (!isBrowserOnline()) {
      this.enterOffline();
      return;
    }

    this.scheduleNextPoll();
  }

  private enterOffline(): void {
    this.clearTimers();
    if (this.state.status === 'offline') {
      return;
    }

    this.setState({
      status: 'offline',
      startedAt: this.state.startedAt ?? Date.now(),
      attempt: this.state.attempt,
    });
  }

  private enterWaking(): void {
    if (this.state.status === 'waking' && this.pollTimer !== null) {
      return;
    }

    this.clearReadyTimer();

    const startedAt = this.state.startedAt ?? Date.now();
    this.setState({
      status: 'waking',
      startedAt,
      attempt: Math.max(this.state.attempt, 1),
    });

    this.scheduleNextPoll();
  }

  private scheduleNextPoll(): void {
    if (this.pollTimer !== null || this.state.status !== 'waking') {
      return;
    }

    const { pollIntervalMs } = getTimingConfig();
    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      void this.executePollTick();
    }, pollIntervalMs);
  }

  private async executePollTick(): Promise<void> {
    if (this.state.status !== 'waking') {
      return;
    }

    if (!isBrowserOnline()) {
      this.enterOffline();
      return;
    }

    const { maxWakeupDurationMs } = getTimingConfig();
    const startedAt = this.state.startedAt ?? Date.now();

    if (Date.now() - startedAt >= maxWakeupDurationMs) {
      this.enterFailed();
      return;
    }

    this.setState({
      status: 'waking',
      startedAt,
      attempt: this.state.attempt + 1,
    });

    const healthy = await this.probeHealth();

    if (this.state.status !== 'waking') {
      return;
    }

    if (healthy) {
      this.markReady();
      return;
    }

    if (!isBrowserOnline()) {
      this.enterOffline();
      return;
    }

    if (Date.now() - startedAt >= maxWakeupDurationMs) {
      this.enterFailed();
      return;
    }

    this.scheduleNextPoll();
  }

  private markReady(): void {
    this.clearTimers();

    this.setState({
      status: 'ready',
      startedAt: this.state.startedAt,
      attempt: this.state.attempt,
    });

    this.resolveWaiters(true);
    this.notifyRecoveredListeners();

    const { readyDisplayDurationMs } = getTimingConfig();
    this.readyTimer = setTimeout(() => {
      this.readyTimer = null;
      if (this.state.status === 'ready') {
        this.setState({
          status: 'idle',
          startedAt: null,
          attempt: 0,
        });
      }
    }, readyDisplayDurationMs);
  }

  private enterFailed(): void {
    this.clearTimers();

    this.setState({
      status: 'failed',
      startedAt: this.state.startedAt,
      attempt: this.state.attempt,
    });

    this.resolveWaiters(false);
  }

  private resolveWaiters(recovered: boolean): void {
    const pending = this.waiters.splice(0);
    for (const resolve of pending) {
      resolve(recovered);
    }
  }

  private notifyRecoveredListeners(): void {
    for (const listener of this.recoveredListeners) {
      try {
        listener();
      } catch {
        // Isola falhas individuais de listeners de recuperação
      }
    }
  }

  private clearPollTimer(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private clearReadyTimer(): void {
    if (this.readyTimer !== null) {
      clearTimeout(this.readyTimer);
      this.readyTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearPollTimer();
    this.clearReadyTimer();
  }

  private setState(nextState: ServerWakeupState): void {
    this.state = nextState;
    useUIStore.getState().setServerWakeup(nextState);
  }
}

export const serverWakeupCoordinator = new ServerWakeupCoordinator();
