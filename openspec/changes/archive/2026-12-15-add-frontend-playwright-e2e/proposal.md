# Proposal

## Why

O `frontend/` do PayTrack atualmente não possui nenhuma suíte de testes automatizados. Isso torna refatorações profundas de interface, estado, formulários e fluxos financeiros arriscadas devido à possibilidade de quebras silenciosas em regras de negócio, contratos de API e isolamento multi-tenant.

## What Changes

- Introduzir infraestrutura de testes E2E com Playwright no pacote `frontend/` utilizando arquitetura híbrida com dois projetos independentes: `full-stack` (API NestJS real + PostgreSQL efêmero) e `mocked` (somente Vite com interceptação de rotas via `page.route()`).
- Provisionar runtime efêmero e isolado para o projeto `full-stack`, reutilizando o padrão de banco PostgreSQL efêmero migrado e subindo backend e frontend em portas dedicadas sem interferir no ambiente ou banco local de desenvolvimento.
- Estruturar fixtures, helpers de massa via API e Page Objects leves compartilhados entre `mocked` e `full-stack`, permitindo promover testes do modo mockado para API real sem reescrever asserções de UI.
- Implementar cobertura E2E `full-stack` para os fluxos críticos de negócio: autenticação e troca de organização (multi-tenancy), cadastros base (fornecedor, cliente, categoria), contas a pagar, contas a receber, pagamentos (baixa total/parcial e estorno) e dashboard.
- Implementar cobertura E2E `mocked` para resiliência de UI (`ServerWakeupDialog`, notificações globais de erro, expiração de sessão 401) e fluxos secundários (relatórios, importação em lote, tags, usuários/configurações da organização, notificações e painel admin).
- Adicionar atributos `data-testid` cirúrgicos em `frontend/src/` apenas nos pontos ambíguos de componentes MUI (como cards de resumo, ações de tabela, seletor de organização e diálogos de confirmação), priorizando seletores semânticos (`getByRole` / `getByLabel`).
- Adicionar scripts dedicados em `frontend/package.json` (`test:e2e`, `test:e2e:full`, `test:e2e:mocked`, `test:e2e:ui`) e atualizar `.gitignore` para artefatos do Playwright.

## Capabilities

### New Capabilities

- `frontend-e2e-runtime`: Ciclo de vida, isolamento de infraestrutura efêmera, separação em projetos Playwright (`full-stack` e `mocked`), mecanismo de promoção de testes mockados para API real e convenções de seletores/autenticação da suíte E2E do frontend.
- `frontend-e2e-coverage`: Cobertura funcional E2E dos fluxos críticos no modo `full-stack` e dos fluxos de resiliência e módulos secundários no modo `mocked`.

### Modified Capabilities

<!-- Nenhuma capacidade existente tem seus requisitos alterados por esta mudança. -->

## Impact

- **`frontend/`**: Nova dependência de desenvolvimento `@playwright/test` (e `@testcontainers/postgresql` / `pg` se o orquestrador de runtime ficar em `frontend/` ou reutilizar helper do `backend/`), configuração `playwright.config.ts`, diretório `frontend/e2e/`, scripts no `frontend/package.json`, ajuste de TypeScript/ESLint se necessário para incluir/isolar `e2e/` e `data-testid` cirúrgicos em componentes específicos de `frontend/src/`.
- **`backend/`**: Nenhuma alteração de regra de negócio ou schema; apenas eventual script/entrypoint de inicialização de teste ou seed mínimo para E2E reutilizando o ambiente determinístico já existente.
- **Raiz do repositório**: Atualização de `.gitignore` (`playwright-report/`, `test-results/`, `frontend/e2e/.auth/`).
