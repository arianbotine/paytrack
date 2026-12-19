# Tasks

## 1. Estado de Wakeup e Coordenador Único

- [x] 1.1 Atualizar `frontend/src/lib/stores/uiStore.ts` substituindo `serverWaking`/`retryAttempt` por `serverWakeup: { status, startedAt, attempt }` (`'idle' | 'waking' | 'offline' | 'ready' | 'failed'`) fora da persistência, e verificar tipagem com `cd frontend && npm run build`.
- [x] 1.2 Criar `frontend/src/lib/api/serverWakeupCoordinator.ts` com máquina de estados única (`idle`, `waking`, `offline`, `ready`, `failed`), sonda single-flight em `GET /api/health` sem headers customizados (timeout 4s), polling único (intervalo 3s, orçamento 120s), listener de eventos `online`/`offline` do navegador, fila `waitForServerReady()`, callbacks `onServerRecovered()` e ação manual `retryNow()`, verificando compilação com `cd frontend && npm run build`.

## 2. Integração com Axios, Bootstrap de Sessão e TanStack Query

- [x] 2.1 Adicionar flags internas tipadas no `InternalAxiosRequestConfig` (`_silent`, `_skipWakeup`, `_wakeupRetried`) e refatorar `frontend/src/lib/api/interceptors.ts` e `frontend/src/lib/api.ts` para usar timer proativo por requisição (~3,5s) + `serverWakeupCoordinator` (removendo `pollingHealth`, `wakeupRetryCount` global e headers HTTP `X-Silent-Request`/`X-Health-Check`), verificando com `cd frontend && npm run build && npm run lint:check`.
- [x] 2.2 Atualizar `frontend/src/lib/hooks/useAuthBootstrap.ts`, `frontend/src/lib/hooks/useServerKeepAlive.ts`, `frontend/src/features/auth/pages/LoginPage.tsx` e `frontend/src/main.tsx` para usar `_silent`/`_skipWakeup`, permitir recuperação automática do bootstrap de sessão no acesso direto a `/dashboard` (logando em `200 OK` ou redirecionando para `/login` em `401`) e revalidar queries falhas no `queryClient` via `onServerRecovered()`, verificando com `cd frontend && npm run build && npm run lint:check`.

## 3. Redesign de UX e Acessibilidade do `ServerWakeupDialog`

- [x] 3.1 Redesenhar `frontend/src/shared/components/ServerWakeupDialog.tsx` seguindo o modo *Operate* (`PRODUCT.md` e `frontend/src/lib/theme.ts`): estados `waking` (cronômetro real decorrido `mm:ss`, referência honesta ~50s, etapas claras, barra suave), `ready` (micro-confirmação verde "Conexão restabelecida" antes de fechar), `offline` ("Sem conexão com a internet" com retomada automática) e `failed` (botões "Tentar novamente" via `coordinator.retryNow()` e "Recarregar página"), com `role="status"`, `aria-live="polite"` e respeito a `useReducedMotion()`, verificando com `cd frontend && npm run build && npm run lint:check`.

## 4. Simulação e Validação E2E (Playwright Mocked)

- [x] 4.1 Criar suíte E2E mockada em `frontend/e2e/tests/` cobrindo: (a) acesso direto a `/dashboard` durante cold start com sessão válida recuperando automaticamente sem F5; (b) acesso direto a `/dashboard` durante cold start com refresh retornando `401` redirecionando para `/login` e fechando o diálogo; (c) múltiplas requisições paralelas falhando com `503`/rede sem estourar tentativas e recarregando os dados automaticamente; (d) requisição lenta com `/api/health` retornando `200 OK` sem abrir o diálogo; (e) estado `offline` com retomada automática ao voltar `online`; e (f) estado `failed` com recuperação ao clicar em "Tentar novamente", validando com `cd frontend && npm run test:e2e:mocked`.
- [x] 4.2 Executar validação completa do pacote afetado (`cd frontend && npm run build && npm run lint:check && npm run test:e2e:mocked`) e confirmar ausência de regressões nos testes mockados existentes.
