# Spec Delta

## ADDED Requirements

### Requirement: Isolamento de dependências do runtime E2E em relação ao build de produção
As dependências exclusivas do runtime E2E do frontend SHALL ser isoladas em `frontend/e2e/package.json` para não serem instaladas nem empacotadas no build cache de produção, preservando a execução dos comandos `npm run test:e2e*` a partir de `frontend/`.

#### Scenario: Instalação de produção sem dependências de E2E
- **WHEN** `npm install` ou `npm ci` é executado em `frontend/` (como no deploy do Vercel)
- **THEN** `@playwright/test`, `@testcontainers/postgresql` e `pg` não são instalados em `frontend/node_modules`, eliminando os warnings de `install-scripts` de `ssh2`, `cpu-features` e `protobufjs`

#### Scenario: Instalação explícita e execução da suíte E2E em desenvolvimento ou CI
- **WHEN** o operador instala as dependências E2E via `npm run test:e2e:install` (ou `npm --prefix e2e ci`) em `frontend/` e executa `npm run test:e2e:mocked`, `npm run test:e2e:full` ou `npm run test:e2e`
- **THEN** o runner Playwright executa normalmente a partir de `frontend/` preservando os projetos `mocked` e `full-stack` e todos os artefatos de diagnóstico
