# Design

## Context

Veja `proposal.md` para a motivação desta mudança.

Atualmente o fluxo de consultas por IA atravessa quatro camadas do monorepo:
1. **Serviço Python (`ai-query-engine/`)**: FastAPI + Vanna OSS + SQLAlchemy. Executa apenas consultas `SELECT` no PostgreSQL (não cria tabelas, views, roles ou extensões) e armazena treinos localmente em `data/vanna/training_store.json`.
2. **Backend (`backend/`)**:
   - `AiQueryModule` (`POST /api/ai-query/chat`) atua como gateway HTTP com `fetch` nativo usando `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` e `AI_SERVICE_TIMEOUT_MS`.
   - `SystemSettingsModule` (`GET /api/system-settings/features`, `GET/PATCH /api/admin/system-settings`) persiste a tabela singleton `system_settings` (`id = 'global'`), criada na migration `20260614000000_add_system_settings`, hoje contendo apenas a coluna `ai_query_chat_enabled`.
3. **Frontend (`frontend/`)**:
   - `AiQueryFloatingChat` montado globalmente em `MainLayout.tsx`.
   - `AdminSystemSettingsPage` em `/admin/system-settings` (navegável via `AdminLayout` e `AdminDashboardPage`), exibindo o switch de `aiQueryChatEnabled`.
4. **Infra, testes e documentação**: `Makefile`, `render.yaml`, `backend/.env.example`, `backend/tests/e2e/ai-query/ai-query-chat.e2e-spec.ts`, `backend/tests/e2e/system-settings/system-settings.e2e-spec.ts`, `backend/tests/helpers/e2e-env.ts`, `backend/tests/README.md`, `openspec/specs/backend-e2e-runtime/spec.md`, `openspec/config.yaml`, `.agents/rules/ai-query-engine-security.md`, `AGENTS.md`, `.agents/rules/code-comments.md`, `.github/instructions/testing-quality.md` e `.agents/skills/sonar-improvement-plan/`.

Restrições verificadas na base:
- `bff-mobile/` e `mobile/` não possuem nenhuma referência ao `ai-query-engine` ou `system-settings`.
- Nenhuma dependência em `backend/package.json` ou `frontend/package.json` é exclusiva do fluxo de IA (`recharts` permanece usado em dashboard e relatórios).
- Os headers CORS `X-Health-Check` e `X-Silent-Request` em `backend/src/main.ts` foram adicionados no mesmo commit histórico do chatbot, mas continuam em uso por `frontend/src/lib/api/interceptors.ts`, `LoginPage.tsx`, `usePayments.ts` e `useServerKeepAlive.ts` e devem ser mantidos.

## Goals / Non-Goals

**Goals:**
- Remover 100% do código, testes, infraestrutura, variáveis e documentação exclusivos do `ai-query-engine` sem deixar código morto ou referências quebradas.
- Manter o módulo `system-settings` (tabela, API, página administrativa e teste E2E) íntegro, testável e livre de campos legados, pronto para inclusão futura de novas flags ou configurações globais.
- Garantir migração de banco versionada e segura para ambientes já migrados (incluindo produção), sem alterar migrações históricas.
- Fornecer um checklist claro e ordenado para limpeza do ambiente produtivo (serviço, variáveis de ambiente e credenciais/roles associados).

**Non-Goals:**
- Projetar ou implementar a nova arquitetura de IA / consultas analíticas.
- Introduzir novas feature flags ou remodelar `system_settings` para formato genérico chave-valor/JSON neste momento (novas flags poderão ser adicionadas como colunas tipadas ou JSON quando o requisito real existir).
- Remover ou alterar registros históricos arquivados em `openspec/changes/archive/`.
- Executar manualmente comandos no painel de produção (Render/Neon/provedor) durante a etapa de código — serão documentados no plano de migração.

## Decisions

### 1. Preservar `system-settings` com contrato vazio preparado para extensão
- **Decisão**: Manter `SystemSettingsModule`, a tabela `system_settings` (com `id = 'global'`, `created_at`, `updated_at`), os endpoints `GET /api/system-settings/features`, `GET /api/admin/system-settings`, `PATCH /api/admin/system-settings`, a rota `/admin/system-settings` e o spec E2E correspondente, removendo apenas o campo `aiQueryChatEnabled`, o método `ensureAiQueryChatEnabled()` e o formulário específico do chat.
- **Justificativa**: Preserva a fundação de governança global (guardas de system admin, padrão singleton no Prisma, navegação no painel admin e cobertura E2E) para que futuras flags entrem com atrito mínimo, sem manter nenhum traço do `ai-query-engine`.
- **Alternativa considerada**: Remover integralmente `system-settings` e dropar a tabela `system_settings`. Descartada por decisão do produto para evitar retrabalho quando novas flags globais forem adicionadas.

### 2. Nova migration Prisma aditiva removendo apenas a coluna `ai_query_chat_enabled`
- **Decisão**: Criar uma nova migration Prisma versionada (`remove_ai_query_chat_enabled_from_system_settings`) com `ALTER TABLE "system_settings" DROP COLUMN IF EXISTS "ai_query_chat_enabled";` e atualizar `model SystemSettings` em `backend/prisma/schema.prisma`, mantendo intocada a migration histórica `20260614000000_add_system_settings`.
- **Justificativa**: Mantém o histórico de migrações imutável e compatível com bancos de produção e com o runtime efêmero de E2E (que aplica todas as migrações em sequência). Usar `DROP COLUMN IF EXISTS` torna a migration resiliente em ambientes parciais.
- **Alternativa considerada**: Editar a migration antiga `20260614000000_add_system_settings`. Descartada porque quebra checksums do Prisma em bancos já migrados.

### 3. Contrato HTTP com DTOs vazios e validação estrita preservada
- **Decisão**: Manter `SystemSettingsResponseDto` e `UpdateSystemSettingsDto` como classes vazias (sem `aiQueryChatEnabled`) e `SystemSettingsService.getSettings()` / `updateSettings()` garantindo o registro singleton `global` via `prisma.systemSettings.upsert({ where: { id: 'global' }, update: {}, create: { id: 'global' } })` e retornando `{}`.
- **Justificativa**: Como `backend/src/main.ts` registra `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`, `PATCH /api/admin/system-settings` aceita `{}` com `200` e rejeita automaticamente com `400` qualquer campo não declarado — incluindo o legado `aiQueryChatEnabled` — sem necessidade de validação manual ad-hoc.
- **Alternativa considerada**: Remover temporariamente o endpoint `PATCH /api/admin/system-settings`. Descartada porque desmontaria parte do contrato administrativo que se deseja manter pronto.

### 4. Estado vazio limpo na `AdminSystemSettingsPage`
- **Decisão**: Manter a consulta `GET /admin/system-settings` via TanStack Query na `AdminSystemSettingsPage` (removendo `useForm`, `useMutation`, switch e alerta sobre chat analítico) e renderizar um estado vazio claro em português informando que ainda não há configurações globais ou feature flags cadastradas.
- **Justificativa**: Evita dead code de formulário/mutação que não salva nada, remove qualquer menção ao chat analítico e mantém a página funcional, consistente com o restante do painel admin e pronta para receber controles futuros.
- **Alternativa considerada**: Deixar o botão "Salvar configuração" desabilitado sem campos. Descartada por pior UX e código de formulário ocioso.

### 5. Varredura ampla para eliminação de referências desconexas
- **Decisão**: Remover além do código-fonte todos os pontos auxiliares (`Makefile`, `render.yaml`, `backend/.env.example`, `backend/tests/helpers/e2e-env.ts`, `backend/tests/README.md`, `.agents/rules/ai-query-engine-security.md`, referências em `AGENTS.md`, `.agents/rules/code-comments.md`, `.github/instructions/testing-quality.md`, `.agents/skills/sonar-improvement-plan/` e `openspec/config.yaml`) e validar com busca global (`git grep`) ao final.
- **Justificativa**: Garante que nenhum script local (`make up`, `make setup`, `make logs`, `make down`), blueprint de deploy ou instrução de agente tente interagir com um diretório ou endpoint inexistente.

## Risks / Trade-offs

- **[Ordem de deploy vs migration em produção]** → Se a migration que remove `ai_query_chat_enabled` for aplicada *antes* do deploy do novo backend, o backend antigo ainda consultaria a coluna `ai_query_chat_enabled` e falharia em `/system-settings/features` e `/admin/system-settings`. **Mitigação**: Fazer primeiro o deploy do novo backend e frontend (que já não leem `ai_query_chat_enabled`), e em seguida aplicar `npx prisma migrate deploy` no banco de produção.
- **[Cache/bundle antigo do frontend durante rollout]** → Usuários com a aba antiga aberta podem chamar `GET /api/system-settings/features` e receber `{}` (sem `aiQueryChatEnabled`). **Mitigação**: No componente antigo, `!featureFlags?.aiQueryChatEnabled` é avaliado como `true` e apenas oculta o botão de chat silenciosamente, sem erro na UI; qualquer POST antigo para `/api/ai-query/chat` retornará `404`.
- **[Artefatos locais não versionados residuais]** → `ai-query-engine/.env`, `ai-query-engine/.venv`, `logs/ai-query-engine.log` e `logs/.pids.ai` podem existir na máquina local e `backend/.env` local ainda conter `AI_SERVICE_*`. **Mitigação**: Incluir tarefa explícita para remover o diretório `ai-query-engine/` por completo no workspace e limpar as chaves `AI_SERVICE_*` do `backend/.env` local.
- **[Credenciais ou role dedicado em produção]** → Se existir usuário PostgreSQL read-only exclusivo ou chaves `GEMINI_API_KEY`/`OPENROUTER_API_KEY` criadas apenas para o serviço, elas não são removidas pelo Git. **Mitigação**: Incluir checklist explícito na seção de plano de migração abaixo.

## Migration Plan

Ordem segura para aplicar em produção:

1. **Deploy da aplicação (Backend + Frontend)**:
   - Publicar a versão sem `AiQueryModule`, sem `AiQueryFloatingChat` e com `SystemSettings` já desacoplado da coluna `ai_query_chat_enabled`.
   - Neste intervalo curto antes da migration, a coluna antiga apenas fica ignorada no PostgreSQL (Prisma não seleciona colunas fora do schema gerado), sem downtime.
2. **Aplicação da migration no banco de produção**:
   - Executar `npx prisma migrate deploy` (usando `DIRECT_DATABASE_URL`, conforme política do projeto) para remover a coluna `ai_query_chat_enabled` da tabela `system_settings`.
3. **Limpeza de infraestrutura e variáveis de ambiente em produção**:
   - **Serviço `paytrack-ai-query-engine`** (Render / provedor): desativar e deletar o web service (o que descarta `POSTGRES_*`, `LLM_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `QUERY_LIMIT`, `QUERY_TIMEOUT_SECONDS`, `AI_ENGINE_API_KEY`, `TEXT_TO_SQL_PROVIDER`, `VANNA_*`).
   - **Serviço `paytrack-backend`** (Render / Railway): remover as variáveis `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` e `AI_SERVICE_TIMEOUT_MS`.
   - **Banco PostgreSQL / Neon (verificação manual)**: caso exista usuário/role read-only exclusivo do `ai-query-engine`, revogar permissões e remover o role.
   - **Chaves de provedores LLM (opcional)**: revogar `GEMINI_API_KEY` e `OPENROUTER_API_KEY` nos respectivos painéis se não forem usadas em outros projetos.
4. **Rollback (se necessário)**:
   - Como a remoção da coluna `ai_query_chat_enabled` descarta apenas um booleano (padrão `false`), um rollback exigiria reverter o commit da aplicação e reaplicar uma migration adicionando novamente a coluna `ai_query_chat_enabled BOOLEAN NOT NULL DEFAULT false`.
