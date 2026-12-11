# Tasks

## 1. Banco de Dados e Prisma

- [x] 1.1 Remover o campo `aiQueryChatEnabled` do model `SystemSettings` em `backend/prisma/schema.prisma`, mantendo `id` (`@default("global")`), `createdAt`, `updatedAt` e `@@map("system_settings")`, e verificar a sintaxe com `cd backend && npx prisma validate`.
- [x] 1.2 Criar nova migration Prisma versionada (`backend/prisma/migrations/<timestamp>_remove_ai_query_chat_enabled_from_system_settings/migration.sql`) executando `ALTER TABLE "system_settings" DROP COLUMN IF EXISTS "ai_query_chat_enabled";` sem alterar a migration histórica `20260614000000_add_system_settings`, regenerar o cliente com `cd backend && npx prisma generate` e verificar a geração limpa sem erros.

## 2. Backend e Testes E2E

- [x] 2.1 Remover o diretório `backend/src/modules/ai-query/` e retirar o import/registro de `AiQueryModule` em `backend/src/app.module.ts`, verificando que não restam referências a `AiQueryModule` ou `AiQueryService` em `backend/src/`.
- [x] 2.2 Atualizar `backend/src/modules/system-settings/dto/system-settings.dto.ts` e `backend/src/modules/system-settings/system-settings.service.ts` para remover `aiQueryChatEnabled` e `ensureAiQueryChatEnabled()`, preservando `getSettings()` e `updateSettings()` garantindo o registro singleton `global` e retornando `{}`, e validar compilação com `cd backend && npm run build`.
- [x] 2.3 Remover as variáveis `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` e `AI_SERVICE_TIMEOUT_MS` (e respectivo comentário) de `backend/.env.example` e do `backend/.env` local (se presentes), verificando ausência de chaves `AI_SERVICE_*` nos dois arquivos.
- [x] 2.4 Remover `backend/tests/e2e/ai-query/ai-query-chat.e2e-spec.ts` (e o diretório vazio `backend/tests/e2e/ai-query/`), remover os defaults `AI_SERVICE_URL` e `AI_SERVICE_API_KEY` de `backend/tests/helpers/e2e-env.ts`, atualizar `backend/tests/README.md` removendo menções a `AI_SERVICE_*` e `ai-query`, e atualizar `backend/tests/e2e/system-settings/system-settings.e2e-spec.ts` para validar `401`, `403`, `200 {}` com persistência do registro `global` e `400` para campos não reconhecidos (incluindo `aiQueryChatEnabled`), verificando sucesso com `cd backend && npm run test:e2e -- system-settings`.

## 3. Frontend

- [x] 3.1 Remover `frontend/src/features/ai-query/` (`AiQueryFloatingChat.tsx`) e retirar o import e a renderização de `<AiQueryFloatingChat />` em `frontend/src/shared/components/Layout/MainLayout.tsx`, verificando que não restam referências a `ai-query` ou `AiQueryFloatingChat` em `frontend/src/`.
- [x] 3.2 Atualizar `frontend/src/features/admin/pages/AdminSystemSettingsPage.tsx` para remover o formulário, mutação e referências a `aiQueryChatEnabled`/chat analítico, mantendo a consulta a `GET /admin/system-settings` e exibindo um estado vazio informativo em português preparado para futuras flags (preservando rota em `App.tsx`, menu em `AdminLayout.tsx` e card em `AdminDashboardPage.tsx`), e validar compilação com `cd frontend && npm run build`.

## 4. Serviço Python, Orquestração e Deploy

- [x] 4.1 Remover completamente o diretório `ai-query-engine/` do repositório e do workspace local (incluindo arquivos locais como `.env` e `.venv`, bem como eventuais `logs/ai-query-engine.log` e `logs/.pids.ai`), verificando que o caminho `ai-query-engine` não existe mais.
- [x] 4.2 Remover do `Makefile` as variáveis `AI_DIR`/`AI_PORT`, os alvos `ai-setup`, `ai-up`, `ai-down`, `logs-ai` e todas as referências ao AI Query Engine em `.PHONY`, `help`, `setup`, `up`, `down`, `logs` e `status`, verificando que `make help` executa sem erros e sem menções ao serviço.
- [x] 4.3 Remover o serviço `paytrack-ai-query-engine` e as variáveis `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` e `AI_SERVICE_TIMEOUT_MS` do serviço `paytrack-backend` em `render.yaml`, verificando que o YAML permanece válido e sem referências residuais ao serviço de IA.

## 5. Governança, Regras e Documentação

- [x] 5.1 Remover `.agents/rules/ai-query-engine-security.md` e remover referências ao `ai-query-engine` / `ai-query` em `AGENTS.md`, `.agents/rules/code-comments.md`, `.github/instructions/testing-quality.md`, `.agents/skills/sonar-improvement-plan/SKILL.md`, `.agents/skills/sonar-improvement-plan/references/plan-template.md` e `openspec/config.yaml`, verificando a consistência dos links e tabelas atualizadas.

## 6. Validação Integrada Final

- [x] 6.1 Executar busca global no repositório (`git grep`) por `ai-query`, `ai_query`, `aiQuery`, `AI_SERVICE_`, `AI_ENGINE_`, `AI_PORT`, `AI_DIR` e `vanna` (excluindo `openspec/changes/archive/` e a migration histórica `20260614000000_add_system_settings`) e confirmar zero referências desconexas.
- [x] 6.2 Executar `cd backend && npm run build && npm test -- --runInBand && npm run test:e2e` e `cd frontend && npm run build`, confirmando 100% de aprovação na compilação e nos testes sem falhas ou alertas de contratos quebrados.

## Workflow follow-up

- Sincronizar as specs e arquivar a change (`openspec-archive-change`) após revisão e aprovação das alterações.
- Em produção, executar na ordem segura descrita em `design.md`: (1) deploy do backend e frontend, (2) `npx prisma migrate deploy` no banco de produção, (3) remoção do serviço `paytrack-ai-query-engine` no provedor, (4) remoção de `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` e `AI_SERVICE_TIMEOUT_MS` do `paytrack-backend` e (5) revisão/revogação de eventual usuário PostgreSQL read-only ou chaves LLM (`GEMINI_API_KEY` / `OPENROUTER_API_KEY`) exclusivos do serviço.
