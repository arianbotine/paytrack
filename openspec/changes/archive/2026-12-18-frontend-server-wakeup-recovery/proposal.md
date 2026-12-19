# Proposal

## Why

Quando o backend do PayTrack no Render está adormecido (cold start de ~50s), o fluxo atual de reconexão no frontend frequentemente deixa a modal "Servidor está acordando..." travada indefinidamente ou abandona a tela em estado de erro/logout mesmo após o servidor subir, forçando o usuário a recarregar a página manualmente (F5). Além disso, durante os ~50s em que o proxy do Render segura a conexão aberta, o usuário não recebe feedback oportuno, e falhas locais de rede (como offline) são tratadas indistintamente como cold start.

## What Changes

- Introduzir um coordenador único de ciclo de vida de conexão e wakeup no frontend (`IDLE` -> `WAKING` -> `READY` / `FAILED`, além do estado `OFFLINE`), substituindo as flags distribuídas e o contador global compartilhado em `interceptors.ts`.
- Implementar detecção proativa de servidor frio (~3.5s em requisição em voo + sonda única em `/api/health`) e fila single-flight de requisições pendentes que são reexecutadas automaticamente assim que `/api/health` responde `200 OK`.
- Integrar `useAuthBootstrap` e o `QueryClient` (TanStack Query) ao coordenador para que, ao acessar rotas como `/dashboard` diretamente durante um cold start, a sessão seja restaurada automaticamente (abrindo o dashboard se o refresh token for válido, ou redirecionando para `/login` se receber `401`) e queries com erro sejam revalidadas sem exigir F5.
- Substituir os headers HTTP customizados `X-Silent-Request` e `X-Health-Check` por flags internas tipadas na configuração do Axios, evitando preflights CORS (`OPTIONS`) desnecessários em `/api/health` e `/api/auth/refresh`.
- Redesenhar o `ServerWakeupDialog` seguindo o tom claro, objetivo e confiável do PayTrack (`PRODUCT.md`, modo *Operate*), com cronômetro real decorrido, progresso calibrado, micro-confirmação de reconexão, estado diferenciado para ausência de internet, estado de falha recuperável com ação manual ("Tentar novamente" / "Recarregar página") e acessibilidade WCAG 2.1 AA (`aria-live`, `prefers-reduced-motion`).
- Adicionar cobertura E2E mockada em Playwright simulando cold start (~50s comprimido), recuperação automática para `/dashboard` e `/login`, estado offline e falha com retry manual.

## Capabilities

### New Capabilities

- `frontend-server-wakeup-recovery`: Detecção proativa de cold start do backend no frontend web, coordenação single-flight de polling e fila de reexecução automática de requisições/sessão/queries sem recarregamento manual, diferenciação de estado offline e experiência de status e recuperação acessível no `ServerWakeupDialog`.

### Modified Capabilities

## Impact

- **Código afetado (`frontend/` apenas):**
  - `frontend/src/lib/api.ts` e `frontend/src/lib/api/interceptors.ts` (novo coordenador de wakeup, flags internas no `AxiosRequestConfig` e remoção de loops concorrentes)
  - `frontend/src/lib/hooks/useAuthBootstrap.ts` e `frontend/src/lib/hooks/useServerKeepAlive.ts`
  - `frontend/src/lib/stores/uiStore.ts` (estado estruturado do ciclo de wakeup: fase, timestamp de início, erro/offline)
  - `frontend/src/main.tsx` (registro do `QueryClient` para refetch automático de queries falhas após recuperação)
  - `frontend/src/features/auth/pages/LoginPage.tsx` (sonda inicial alinhada ao coordenador)
  - `frontend/src/shared/components/ServerWakeupDialog.tsx` (redesign de UX, acessibilidade e estados `waking`, `ready`, `offline`, `failed`)
  - `frontend/e2e/tests/` (novo spec Playwright no projeto `mocked`)
- **Fora de escopo:** Alterações em `backend/`, `bff-mobile/` e `mobile/`.
