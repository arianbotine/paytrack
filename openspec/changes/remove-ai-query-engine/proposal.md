# Proposal

## Why

O fluxo atual do `ai-query-engine` (microsserviço Python/FastAPI com Text-to-SQL via Vanna, gateway NestJS e chat flutuante no frontend) será repensado com uma arquitetura diferente no futuro. Mantê-lo parcialmente desativado no repositório gera código morto, manutenção desnecessária em infra/deploy, variáveis órfãs em produção e atrito na suíte de testes e documentação.

## What Changes

- **BREAKING**: Remover integralmente o serviço `ai-query-engine/` (código Python, `Dockerfile`, lockfiles, store local do Vanna e configurações).
- **BREAKING**: Remover o módulo gateway `backend/src/modules/ai-query/` (`POST /api/ai-query/chat`) e seu registro em `backend/src/app.module.ts`.
- **BREAKING**: Remover a coluna `ai_query_chat_enabled` da tabela `system_settings` via nova migração Prisma versionada, removendo também o campo `aiQueryChatEnabled` dos DTOs/serviço de `system-settings` e o método `ensureAiQueryChatEnabled()`.
- Preservar o módulo `system-settings` (`GET /api/system-settings/features`, `GET/PATCH /api/admin/system-settings`, tabela `system_settings` com singleton `global` e rota `/admin/system-settings`) com estrutura vazia e segura, pronta para receber futuras flags ou configurações globais.
- Remover o componente `AiQueryFloatingChat` (`frontend/src/features/ai-query/`) e sua montagem em `MainLayout.tsx`, atualizando `AdminSystemSettingsPage.tsx` para um estado vazio informativo sem referências ao chat analítico.
- Remover o spec E2E `backend/tests/e2e/ai-query/ai-query-chat.e2e-spec.ts`, limpar defaults `AI_SERVICE_URL` e `AI_SERVICE_API_KEY` em `backend/tests/helpers/e2e-env.ts` e adaptar `backend/tests/e2e/system-settings/system-settings.e2e-spec.ts` ao contrato vazio/extensível.
- Remover todas as referências operacionais e de documentação/governança: `Makefile`, `render.yaml`, `backend/.env.example`, `backend/tests/README.md`, `.agents/rules/ai-query-engine-security.md`, `AGENTS.md`, `.agents/rules/code-comments.md`, `.github/instructions/testing-quality.md`, `.agents/skills/sonar-improvement-plan/` e `openspec/config.yaml`.
- Documentar o checklist operacional para ambiente produtivo (aplicação da migration, desativação do serviço `paytrack-ai-query-engine` no provedor, remoção das variáveis `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` e `AI_SERVICE_TIMEOUT_MS` no backend, e revisão de eventual usuário read-only/chaves LLM).

## Capabilities

### New Capabilities
- `system-settings`: Contrato base de configurações globais e feature flags do sistema (`GET /api/system-settings/features`, `GET/PATCH /api/admin/system-settings`, persistência do registro singleton `global`, rejeição de campos não suportados e estado vazio na interface administrativa).

### Modified Capabilities
- `backend-e2e-runtime`: Remover a exigência de cobertura E2E da rota `ai-query` (que deixa de existir) e manter a cobertura E2E para `system-settings` refletindo o contrato sem `aiQueryChatEnabled`.

## Impact

- **Serviços e pacotes afetados**: `ai-query-engine/` (removido), `backend/` (remoção de `ai-query`, ajuste de `system-settings`, nova migration Prisma, atualização dos testes E2E), `frontend/` (remoção de `features/ai-query`, ajuste de `MainLayout` e `AdminSystemSettingsPage`). `bff-mobile/` e `mobile/` não possuem referências ao fluxo.
- **Banco de dados**: Nova migration versionada (`ALTER TABLE "system_settings" DROP COLUMN IF EXISTS "ai_query_chat_enabled"`), preservando a migration histórica `20260614000000_add_system_settings` e a tabela `system_settings`.
- **Infraestrutura e produção**: Remoção do serviço `paytrack-ai-query-engine` e das variáveis `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` e `AI_SERVICE_TIMEOUT_MS` em `render.yaml` e no provedor de produção; remoção dos targets `ai-*` e `logs-ai` no `Makefile`.
- **Dependências**: Nenhuma dependência de `backend/package.json` ou `frontend/package.json` se torna órfã (`recharts` permanece em uso no dashboard e nos relatórios; backend usava `fetch` nativo).
- **Segurança/CORS**: Headers `X-Health-Check` e `X-Silent-Request` em `backend/src/main.ts` permanecem inalterados pois continuam em uso por interceptors e hooks do frontend.
