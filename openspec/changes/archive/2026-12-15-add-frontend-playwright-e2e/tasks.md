# Tasks

## 1. Infraestrutura Base do Playwright e Higiene

- [x] 1.1 Instalar `@playwright/test` (e `@testcontainers/postgresql` + `pg` caso o orquestrador rode em `frontend/e2e/runtime/`) como dependências de desenvolvimento em `frontend/package.json`, adicionar os scripts `test:e2e`, `test:e2e:mocked`, `test:e2e:full` e `test:e2e:ui` e verificar que `npx playwright --version` executa sem erro em `frontend/`.
- [x] 1.2 Criar `frontend/playwright.config.ts` com os dois projetos independentes (`mocked` e `full-stack` com setup/teardown), navegador Chromium desktop, `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'` e `reporter: 'html'`, verificando que `npx playwright test --list` reconhece os projetos configurados.
- [x] 1.3 Atualizar `.gitignore` na raiz para ignorar `playwright-report/`, `test-results/` e `frontend/e2e/.auth/`, e ajustar configuração TypeScript/ESLint do `frontend/` (se necessário) para que `npm run build` e `npm run lint:check` continuem passando sem incluir arquivos de teste no bundle de produção.

## 2. Runtime Efêmero Full-Stack e Fixtures Compartilhadas

- [x] 2.1 Implementar o orquestrador `frontend/e2e/runtime/` para o projeto `full-stack`: subir PostgreSQL `postgres:16-alpine` em `tmpfs` (com suporte a `E2E_EXTERNAL_DATABASE_URL`), executar `prisma migrate deploy` a partir do `backend/`, carregar seed mínimo determinístico (usuário padrão com duas organizações `Org Alpha` e `Org Beta`, e usuário admin), subir o `backend` em porta dedicada (`3100`) e o `frontend` em porta dedicada (`5174`), aguardando `/api/health` responder `200`, com teardown garantido; verificar executando um smoke test de conectividade e confirmando que o banco local de dev não é alterado e nenhum container órfão permanece após o encerramento.
- [x] 2.2 Implementar `frontend/e2e/fixtures/full-stack.ts` (geração/reuso de `storageState` com `paytrack-auth` + refresh cookie e helper `apiData` via `APIRequestContext` para criar massa isolada por spec) e `frontend/e2e/fixtures/mocked.ts` (stub padrão `200 OK` para `/api/health` e registro modular de handlers via `page.route()`), verificando que ambos os fixtures inicializam corretamente em seus respectivos projetos.
- [x] 2.3 Criar a camada base de Page Objects leves em `frontend/e2e/pages/` (Login, Navegação/OrgSwitcher, Cadastros, Payables, Receivables, Payments, Dashboard) priorizando seletores semânticos (`getByRole` / `getByLabel`) e adicionar `data-testid` cirúrgicos em `frontend/src/` apenas nos pontos ambíguos de componentes MUI, verificando `cd frontend && npm run build`.

## 3. Cobertura Full-Stack (Fluxos Críticos de Negócio)

- [x] 3.1 Implementar `frontend/e2e/specs/full-stack/auth-and-multitenant.spec.ts` cobrindo redirecionamento de rota protegida, login, logout e troca de organização (`Org Alpha` -> `Org Beta`) validando limpeza de cache sem vazamento de registros entre tenants; verificar com `npm run test:e2e:full -- auth-and-multitenant`.
- [x] 3.2 Implementar `frontend/e2e/specs/full-stack/master-data.spec.ts` cobrindo criação e listagem de Fornecedor, Cliente e Categoria via UI contra a API real; verificar com `npm run test:e2e:full -- master-data`.
- [x] 3.3 Implementar `frontend/e2e/specs/full-stack/payables.spec.ts` cobrindo criação de conta a pagar à vista e parcelada, filtragem na listagem, edição e exclusão/cancelamento com validação de valores monetários e datas; verificar com `npm run test:e2e:full -- payables`.
- [x] 3.4 Implementar `frontend/e2e/specs/full-stack/receivables.spec.ts` cobrindo criação de conta a receber, filtragem e edição; verificar com `npm run test:e2e:full -- receivables`.
- [x] 3.5 Implementar `frontend/e2e/specs/full-stack/payments.spec.ts` cobrindo baixa parcial, quitação total e estorno de pagamento refletindo atualização de status e saldo pendente na interface; verificar com `npm run test:e2e:full -- payments`.
- [x] 3.6 Implementar `frontend/e2e/specs/full-stack/dashboard.spec.ts` validando o carregamento do dashboard e consistência dos indicadores após lançamentos reais criados via `apiData`; verificar com `npm run test:e2e:full -- dashboard`.

## 4. Cobertura Mocked (Resiliência de UI e Módulos Secundários)

- [x] 4.1 Implementar `frontend/e2e/specs/mocked/resilience.spec.ts` cobrindo `ServerWakeupDialog` (503 + falha em `/api/health` e recuperação automática), notificação global em erro 400/500 e redirecionamento para `/login` em expiração de sessão (401 sem refresh); verificar com `npm run test:e2e:mocked -- resilience` sem Docker ativo.
- [x] 4.2 Criar handlers tipados por módulo em `frontend/e2e/fixtures/mocks/` (reutilizando tipos de `frontend/src/features/`) e implementar specs em `frontend/e2e/specs/mocked/` para Relatórios (`reports.spec.ts`), Importação em Lote (`batch-import.spec.ts`), Tags/Usuários/Configurações/Notificações (`secondary-modules.spec.ts`) e Painel Admin (`admin.spec.ts`); verificar com `npm run test:e2e:mocked`.
- [x] 4.3 Documentar em `frontend/e2e/README.md` os comandos de execução (`mocked`, `full-stack`, `ui`), o uso de `E2E_EXTERNAL_DATABASE_URL`, a convenção de seletores e o passo a passo para promover um spec de `mocked` para `full-stack`; verificar que todos os comandos documentados executam exatamente como descritos.

## 5. Verificação Integrada

- [x] 5.1 Executar a suíte completa `cd frontend && npm run test:e2e` (ambos os projetos `mocked` e `full-stack`), `cd frontend && npm run build` e `cd frontend && npm run lint:check`, confirmando 100% de aprovação, ausência de containers/processos órfãos e árvore de trabalho limpa de artefatos temporários.
