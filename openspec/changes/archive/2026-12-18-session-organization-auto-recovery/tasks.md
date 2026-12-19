# Tasks

## 1. Banco de Dados e Schema Prisma

- [x] 1.1 Adicionar coluna opcional `lastOrganizationId` (`@map("last_organization_id")`), relação `UserLastOrganization` com `onDelete: SetNull` e índice em `backend/prisma/schema.prisma`, gerando migração Prisma versionada em `backend/prisma/migrations/` e regenerando o Prisma Client; verificar que `cd backend && npx prisma validate` e `npx prisma generate` concluem sem erros.

## 2. Backend: Persistência e Resolução Automática de Organização

- [x] 2.1 Atualizar `UsersRepository` (`backend/src/infrastructure/database/repositories/users.repository.ts`) para suportar atualização de `lastOrganizationId` (em `updateLastOrganization` e opcionalmente em `updateLastLogin`) garantindo que `findByEmailWithActiveOrganizations` e `findByIdWithActiveOrganizations` retornem `lastOrganizationId`; verificar que `cd backend && npm run build` compila sem erros de tipo.
- [x] 2.2 Implementar o helper determinístico de resolução de organização em `AuthService` (`backend/src/modules/auth/auth.service.ts`) e aplicá-lo em `buildAuthSessionResponse()` e `refreshTokens()` (prioridade: `payload.organizationId` no refresh → `user.lastOrganizationId` → única organização ativa → `undefined`), além de persistir `lastOrganizationId` em `selectOrganization()`, `redeemInviteCode()` e nas resoluções automáticas (limpando para `null` quando o histórico anterior não for mais válido e nenhuma org for resolvida); verificar com novos casos unitários em `backend/src/modules/auth/auth.service.spec.ts` executando `cd backend && npx jest src/modules/auth/auth.service.spec.ts`.

## 3. Frontend: Guarda de Rotas Multi-Tenant e Fluxo Pós-Autenticação

- [x] 3.1 Criar o helper compartilhado `resolvePostAuthRoute` (e validação segura de rota de retorno) em `frontend/src/features/auth/utils/resolvePostAuthRoute.ts` e adotá-lo em `LoginPage.tsx`, `GoogleSignInButton.tsx` e `RegisterPage.tsx`; verificar com testes unitários ou build TypeScript (`cd frontend && npm run build`) sem erros.
- [x] 3.2 Atualizar `PrivateRoute` em `frontend/src/App.tsx` para bloquear renderização de `MainLayout` quando `user.currentOrganization` estiver ausente, redirecionando automaticamente via `resolvePostAuthRoute(user)` e preservando a rota solicitada em `location.state.from`; atualizar `SelectOrganizationPage.tsx` para aguardar `isBootstrapping`, validar `isAuthenticated` e navegar para `location.state.from` (ou `/dashboard`) após selecionar organização ou resgatar código; atualizar `setupRefreshInterceptor` em `frontend/src/lib/api/interceptors.ts` para sincronizar `user` no `authStore` quando o refresh retornar `user` + `accessToken`; verificar que `cd frontend && npm run build` passa.
- [x] 3.3 Adicionar testes E2E mockados em `frontend/e2e/specs/mocked/` cobrindo acesso direto a `/dashboard` e `/payables` com sessão válida em três cenários: (a) refresh devolvendo última organização recuperada renderiza a rota diretamente sem erro 403, (b) refresh sem `currentOrganization` para usuário com múltiplas empresas redireciona para `/select-organization` e retorna à rota original após seleção, (c) refresh sem `currentOrganization` para usuário sem empresas redireciona para `/select-organization` (onboarding) e para `isSystemAdmin` sem empresas redireciona para `/admin`, além de reload direto em `/select-organization`; verificar executando a suíte Playwright mockada correspondente em `frontend/`.

## 4. Validação Final

- [x] 4.1 Executar validação completa dos pacotes afetados (`cd backend && npm run build && npm test` e `cd frontend && npm run build`) e confirmar que todos os testes passam sem regressões.
