# Design

## Context

O frontend web do PayTrack (`frontend/`, React + Vite + MUI + TanStack Query + Zustand) consome a API NestJS hospedada no Render (`render.yaml` / `frontend/vercel.json`). Em períodos de inatividade, o serviço no Render entra em cold start (~50s), período em que o proxy segura conexões abertas ou retorna `502`/`503` sem headers CORS (manifestados no Axios como `ERR_NETWORK`).

Ver [proposal.md](proposal.md) para a motivação completa. Na implementação atual ([interceptors.ts](../../../frontend/src/lib/api/interceptors.ts), [useAuthBootstrap.ts](../../../frontend/src/lib/hooks/useAuthBootstrap.ts), [ServerWakeupDialog.tsx](../../../frontend/src/shared/components/ServerWakeupDialog.tsx)), quatro problemas estruturais causam travamentos e exigem F5:
1. `checkServerHealth()` só inicia `pollHealthUntilReady()` em `ECONNABORTED`, mas branches de erro/lentidão setam `serverWaking: true` sem polling ativo.
2. `wakeupRetryCount` é global e compartilhado entre requisições paralelas, estourando o limite em poucos segundos quando várias queries falham juntas.
3. A detecção de requisição lenta só roda no response interceptor (após a resposta ou erro), deixando o usuário até 50s em spinner mudo.
4. `useAuthBootstrap` desloga em qualquer erro de rede e o TanStack Query não refaz queries falhas após o servidor voltar.

## Goals / Non-Goals

**Goals:**
- Consolidar toda a coordenação de cold start, polling de `/api/health`, fila de espera e notificação de recuperação em um módulo único e testável (`serverWakeupCoordinator`).
- Garantir que `ServerWakeupDialog` nunca entre em estado aberto sem um mecanismo ativo de saída (`polling`, listener `online` ou estado `failed` com botão de retry).
- Eliminar preflights CORS (`OPTIONS`) desnecessários causados por headers HTTP internos (`X-Silent-Request`, `X-Health-Check`).
- Redesenhar o `ServerWakeupDialog` sob o modo *Operate* (alinhado ao `PRODUCT.md` e tema Slate/Blue de `frontend/src/lib/theme.ts`), com cronômetro real, confirmação de reconexão e acessibilidade WCAG 2.1 AA.
- Validar todos os cenários críticos via testes E2E mockados em Playwright (`frontend/e2e/`).

**Non-Goals:**
- Alterar backend, CORS do backend, BFF mobile ou aplicativo Expo/React Native.
- Implementar service workers ou modo offline completo de leitura/escrita (o estado offline cobre apenas detecção e retomada automática de conectividade).
- Substituir o `useServerKeepAlive` existente (apenas alinhar suas flags internas para não disparar preflight desnecessário).

## Decisions

### 1. Máquina de estados única (`serverWakeupCoordinator.ts`) separada dos interceptors Axios

Criar `frontend/src/lib/api/serverWakeupCoordinator.ts` encapsulando o estado e os timers fora do closure do interceptor:

```text
Estados: 'idle' | 'waking' | 'offline' | 'ready' | 'failed'
```

- **Por quê:** Evita corrida entre `pollHealthUntilReady` e `retryWithWakeup`, elimina o contador global `wakeupRetryCount` compartilhado entre requisições e permite que `useAuthBootstrap`, `LoginPage`, `ServerWakeupDialog` e `QueryClient` interajam com a mesma fonte de verdade.
- **Alternativa descartada:** Corrigir apenas os `if`s dentro de `setupServerWakeupInterceptor` — manteria lógica acoplada, difícil de raciocinar sob concorrência e sem forma limpa de expor `retryNow()` para a UI.

### 2. Instância de sonda limpa (`healthClient`) + flags internas tipadas no Axios

- Criar uma instância Axios dedicada (ou chamada `axios.get` direta com `baseURL` da API e `withCredentials: false`) para sondar `GET /api/health` com timeout de `4000ms`, sem passar pelos interceptors de auth/refresh/wakeup e **sem headers customizados** (`X-Health-Check`).
- Estender `InternalAxiosRequestConfig` via module augmentation em `frontend/src/lib/api/types.ts` (ou no próprio `api.ts`) com flags internas:
  - `_silent?: boolean` (substitui `headers['X-Silent-Request']`)
  - `_skipWakeup?: boolean` (substitui `headers['X-Health-Check']`)
  - `_wakeupRetried?: boolean` (evita loop infinito de retry por requisição)
- **Por quê:** `GET /api/health` sem headers customizados é um *CORS simple request*, evitando um preflight `OPTIONS` extra a cada 3 segundos durante o polling. Da mesma forma, `_silent` não polui headers HTTP no `/auth/refresh`.
- **Alternativa descartada:** Manter headers `X-Silent-Request` / `X-Health-Check` — mantém round-trips `OPTIONS` desnecessários e dependência implícita de `allowedHeaders` no CORS.

### 3. Detecção proativa com timer por requisição + fila `waitForServerReady()`

- **Timer proativo:** No request interceptor, toda requisição elegível (não `_skipWakeup`) agenda um `setTimeout` de `3500ms` (cancelado no response/error). Se o timer disparar enquanto a requisição ainda está em voo e o coordenador estiver em `idle`, o coordenador executa uma única sonda `probeHealth()`.
  - Se `/health` responder `200 OK`: nada muda (servidor saudável, apenas requisição lenta).
  - Se `/health` falhar ou estourar `4000ms`: transiciona para `waking` (ou `offline` se `!navigator.onLine`) e inicia o loop único de polling.
- **Erros de cold start:** Quando uma requisição falha com `ERR_NETWORK`, `ECONNABORTED` ou status `502`/`503`/`504` (e ainda não teve `_wakeupRetried`):
  - Se `!navigator.onLine`: entra em `offline` e aguarda `waitForServerReady()`.
  - Caso contrário: sonda `/health` (reutilizando sonda em andamento). Se falhar, entra em `waking` e aguarda `waitForServerReady()`.
  - Quando `waitForServerReady()` resolve (ao `/health` retornar `200 OK`), a requisição original é reexecutada **uma vez** (`_wakeupRetried = true`).
- **Orçamento de tempo do polling:** Em vez de contar tentativas somadas entre requests, o polling usa janela de tempo total (`MAX_WAKEUP_DURATION_MS = 120_000`, com intervalo de `3000ms` entre sondas). Ao exceder `120s`, transiciona para `failed` (não fecha a modal; exibe botão "Tentar novamente" que chama `coordinator.retryNow()`, zerando o relógio e retomando `waking`).
- **Transição `ready` -> `idle`:** Ao receber `200 OK` no polling, resolve imediatamente a fila `waitForServerReady()` e aciona os callbacks registrados de recuperação (`onRecovered`), enquanto mantém a UI no estado `ready` por `650ms` para dar feedback visual positivo antes de fechar (`idle`).

### 4. Integração com `useAuthBootstrap` e TanStack Query

- **`useAuthBootstrap`:** Continua chamando `api.post('/auth/refresh', undefined, { _silent: true })`. Como essa chamada passa pelo interceptor de wakeup:
  - Se o servidor estiver dormindo, o interceptor aguarda o servidor acordar e reexecuta o `/auth/refresh` automaticamente **antes** de devolver a promise ao `useAuthBootstrap`.
  - Se o refresh retornar `200 OK`, `setAuth()` é chamado e o usuário entra direto no `/dashboard`.
  - Se retornar `401`, o `useAuthBootstrap` chama `logout()` e o `PrivateRoute` redireciona para `/login`.
  - Caso o wakeup atinja `failed` e o usuário clique em "Tentar novamente", `useAuthBootstrap` também expõe um re-trigger (ou reset de `bootstrapPromise` quando ainda não autenticado em falha de rede) para reexecutar o bootstrap ao recuperar.
- **TanStack Query (`main.tsx`):** Registrar um listener `onServerRecovered(() => queryClient.refetchQueries({ predicate: query => query.state.status === 'error' }))` para garantir que qualquer tela já montada que tenha falhado antes da detecção se recupere automaticamente sem F5.

### 5. Estado na `uiStore` e Redesign do `ServerWakeupDialog`

Substituir `serverWaking: boolean` e `retryAttempt: number` na `useUIStore` por um objeto estruturado (não persistido em `localStorage`):

```ts
export type ServerWakeupStatus = 'idle' | 'waking' | 'offline' | 'ready' | 'failed';

export interface ServerWakeupState {
  status: ServerWakeupStatus;
  startedAt: number | null;
  attempt: number;
}
```

No `ServerWakeupDialog.tsx` (alinhado ao tema Slate/Blue de `theme.ts` e `PRODUCT.md`):
- **Aberto quando:** `status !== 'idle'`.
- **Layout:** Card limpo (`maxWidth="xs"`, `borderRadius: 3`, borda `1px solid divider`, fundo `background.paper`, sem gradiente decorativo nem emojis).
- **Indicador visual por estado:**
  - `waking`: ícone de nuvem/servidor discreto em badge circular `primary.lighter` com anel sutil (estático quando `useReducedMotion()` for `true`), título *"Conectando ao servidor"*, subtítulo *"O servidor do PayTrack está iniciando após um período sem uso. Você será reconectado automaticamente."*, barra `LinearProgress` suave calibrada para ~50s (assintótica até 92%), etapa textual progressiva e rodapé tabular (`fontVariantNumeric: 'tabular-nums'`) com tempo real decorrido (`0:18 decorridos · costuma levar ~50s`).
  - `ready`: badge `success.lighter` + ícone de check, barra em `100%` verde, título *"Conexão restabelecida"*, subtítulo *"Retomando seus dados..."*.
  - `offline`: badge `warning.lighter` + ícone `CloudOff`, título *"Sem conexão com a internet"*, subtítulo *"Verifique sua rede. A reconexão acontecerá automaticamente assim que a internet voltar."*
  - `failed`: badge `error.lighter` + ícone de alerta, título *"O servidor está demorando para responder"*, subtítulo *"Não foi possível estabelecer conexão no momento. Tente novamente ou recarregue a página."*, botão primário *"Tentar novamente"* (`coordinator.retryNow()`) e botão secundário *"Recarregar página"* (`window.location.reload()`).
- **Acessibilidade:** `role="status"` e `aria-live="polite"` para anúncios de etapa/status; manter `data-testid="server-wakeup-dialog"` para compatibilidade com testes E2E.

## Risks / Trade-offs

- **[Timer proativo de 3,5s dispara uma sonda extra em requisições naturalmente lentas]** → A sonda `GET /api/health` é ultraleve (não acessa banco, sem preflight CORS) e tem deduplicação single-flight, então o custo de rede é mínimo e nunca abre a modal quando o servidor responde `200 OK`.
- **[Bloqueio de CSP ou CORS ainda parece `ERR_NETWORK` para o JS do navegador]** → O navegador não expõe o motivo exato de `ERR_NETWORK` por segurança; porém, com o timeout finito (`120s`) e o estado `failed` explícito com botão "Tentar novamente" e "Recarregar página", a tela nunca fica presa silenciosamente e o estado `offline` já filtra falhas locais de rede sem internet.
- **[Reexecução de mutações `POST`/`PUT`/`PATCH` após wakeup]** → O `api.ts` já envia `idempotency-key` em mutações; ao reexecutar a `originalRequest`, o header `idempotency-key` já presente na config original é preservado, evitando duplicidade caso o servidor tenha processado parcialmente antes de responder.
- **[Fake timers / tempos longos em testes E2E]** → Permitir sobrescrever os intervalos padrão apenas via configuração injetável/parâmetro interno ou constantes testáveis (mantendo valores de produção seguros por padrão) para que os testes Playwright mockados validem todo o ciclo em poucos segundos.
