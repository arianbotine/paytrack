# Design: Frontend Playwright E2E (Arquitetura Híbrida)

## Context

Veja `proposal.md` (seção *Why*) para a motivação. No estado atual do repositório:
- `frontend/` utiliza React 18, Vite 8, MUI 5, TanStack Query 5, Zustand (`paytrack-auth` em `localStorage`), React Hook Form + Zod e Axios (`withCredentials: true` + `idempotency-key` automático + `ServerWakeupDialog` via `/api/health`).
- `frontend/` não possui nenhum runner de testes nem atributos `data-testid`.
- `backend/` já implementa um runtime E2E efêmero com `@testcontainers/postgresql` (`postgres:16-alpine` em `tmpfs`), `prisma migrate deploy`, defaults determinísticos em `backend/tests/helpers/e2e-env.ts` e fallback `E2E_EXTERNAL_DATABASE_URL`.

## Goals / Non-Goals

**Goals:**
- Estabelecer uma rede de segurança E2E confiável para refatorações profundas no `frontend/`.
- Separar claramente execução rápida sem Docker (`mocked`) e execução integrada contra API + banco real (`full-stack`) via Playwright Projects.
- Garantir isolamento total do banco de desenvolvimento e das portas locais (`3000`, `5173`, `5433`).
- Permitir promover qualquer spec de `mocked` para `full-stack` trocando apenas a fixture de dados, preservando Page Objects e asserções.

**Non-Goals:**
- Substituir os testes unitários ou E2E de contrato já existentes em `backend/`.
- Cobrir múltiplos engines de navegador (Firefox/WebKit) ou testes visuais pixel-a-pixel nesta primeira etapa (foco em Chromium desktop).
- Configurar pipeline de CI remoto (GitHub Actions) nesta mudança — o design apenas mantém o runtime compatível com CI futuro (headless, portas dedicadas, `E2E_EXTERNAL_DATABASE_URL`).

## Decisions

### 1. Dois Playwright Projects no mesmo `frontend/playwright.config.ts`
- **Decisão**: Configurar dois projetos explícitos em `frontend/playwright.config.ts`:
  - `mocked`: `testDir: './e2e/specs/mocked'`, sobe apenas o Vite na porta `5175` (ou dedicada) com `VITE_API_URL` apontando para uma URL determinística interceptada via `page.route()`.
  - `full-stack`: `testDir: './e2e/specs/full-stack'`, utiliza setup/teardown de projeto (`dependencies: ['full-stack-setup']` + `teardown`) para subir PostgreSQL efêmero, aplicar migrações Prisma, carregar seed mínimo, iniciar o backend NestJS em porta dedicada (ex.: `3100`) e o Vite em porta dedicada (ex.: `5174` com `VITE_API_URL=http://127.0.0.1:3100`).
- **Por quê**: O projeto `mocked` não paga o custo nem exige Docker quando o desenvolvedor roda `npm run test:e2e:mocked`; já o `full-stack` só provisiona Postgres + NestJS quando realmente selecionado.
- **Alternativas consideradas**:
  - *Dois arquivos de configuração separados (`playwright.mocked.config.ts` e `playwright.full.config.ts`)*: duplica configuração de reporter, trace, timeouts e dificulta rodar ambos com um único comando `npm run test:e2e`.
  - *Sempre subir backend no `globalSetup`*: tornaria o modo `mocked` dependente de Docker e lento.

### 2. Runtime efêmero `full-stack` reaproveitando o padrão do `backend/`
- **Decisão**: Orquestrar o ambiente `full-stack` em `frontend/e2e/runtime/` usando um script/helper que:
  1. Provisiona um container `postgres:16-alpine` em `tmpfs` (ou usa `E2E_EXTERNAL_DATABASE_URL` se definido).
  2. Executa `prisma migrate deploy` a partir do diretório `backend/` com `NODE_ENV=test` e `DATABASE_URL` apontando exclusivamente para o banco efêmero.
  3. Executa um seed mínimo determinístico (usuário padrão vinculado a 2 organizações `Org Alpha` e `Org Beta`, usuário admin de sistema e credenciais conhecidas apenas de teste).
  4. Inicia o servidor `backend` (buildado ou via `node dist/main` / `tsx`, garantindo que `CORS_ORIGIN` permita a porta do Vite E2E e `PORT=3100`, com throttler relaxado ou compatível com testes).
  5. Aguarda `GET http://127.0.0.1:3100/api/health` responder `200` antes de liberar os specs, e encerra processos filhos + container no teardown.
- **Por quê**: Mantém paridade total com `openspec/specs/backend-e2e-runtime/spec.md`, evita tocar em `.env` ou banco de desenvolvimento e elimina flakiness por banco sujo.
- **Alternativas consideradas**:
  - *Rodar Playwright contra o `docker-compose.yml` de dev*: alto risco de apagar ou poluir dados locais e quebra quando o ambiente local não está no estado esperado.

### 3. Autenticação e isolamento de massa no `full-stack`
- **Decisão**:
  - Gerar `storageState` (capturando `localStorage` com `paytrack-auth` + cookies HTTP de refresh) para o usuário padrão no setup de autenticação, reutilizado pelos specs financeiros.
  - Specs de autenticação (`auth.spec.ts`) e troca de organização (`multi-tenant.spec.ts`) usam contexto limpo (`storageState: { cookies: [], origins: [] }`) para exercitar o fluxo real de login e limpeza de cache.
  - Cada spec financeiro cria sua própria massa de dados de pré-requisito via helper de API autenticado (`e2e/fixtures/api-data.ts`, usando `APIRequestContext` do Playwright) com identificadores únicos por spec, e roda com `workers: 1` no projeto `full-stack` para evitar condições de corrida e rate-limiting.
- **Por quê**: Recriar o banco a cada teste individual tornaria a suíte lenta; criar massa via API por spec mantém execução rápida, previsível e independente entre arquivos.

### 4. Arquitetura de promoção `mocked` -> `full-stack`
- **Decisão**: Organizar `frontend/e2e/` em camadas claras:
  ```text
  frontend/e2e/
    runtime/          # Orquestracao Postgres efemero + Backend + Vite + Seed E2E
    fixtures/
      full-stack.ts   # Fixture com apiData helper + auth real
      mocked.ts       # Fixture que stubba /api/health + registra handlers por modulo
      mocks/          # Handlers isolados por modulo (reports, admin, tags, etc.)
    pages/            # Page Objects leves (LoginPage, PayablesPage, PaymentsPage, ...)
    specs/
      full-stack/     # Fluxos criticos (Tier 1)
      mocked/         # Resiliencia + modulos secundarios (Tier 2)
  ```
  Os specs consomem Page Objects e seletores semânticos compartilhados. A diferença entre um spec `mocked` e um `full-stack` fica concentrada na fixture importada (stub HTTP vs seed via API).
- **Por quê**: Promover um módulo de `mocked` para `full-stack` no futuro exige apenas mover o arquivo, trocar o import da fixture e criar a massa via `apiData` — sem reescrever asserções de tela.

### 5. Seletores semânticos primeiro + `data-testid` cirúrgico
- **Decisão**: Usar `getByRole`, `getByLabel` e `getByText` como padrão em todos os Page Objects e specs. Adicionar `data-testid` em `frontend/src/` exclusivamente em elementos MUI onde o papel ARIA é ambíguo ou instável durante refatorações (ex.: cards de indicadores do Dashboard, botões de ação por linha de tabela, seletor de organização no header e diálogos de confirmação).
- **Por quê**: Seletores semânticos validam acessibilidade e sobrevivem a mudanças de layout/CSS, enquanto `data-testid` cirúrgicos evitam seletores frágeis baseados em classes geradas do MUI (`.Mui...`).

## Risks / Trade-offs

- **[Throttling do NestJS durante execução rápida do Playwright]** → Garantir que o backend iniciado em `NODE_ENV=test` (ou com env dedicada de E2E) não bloqueie rajadas legítimas de chamadas de setup/UI com HTTP 429.
- **[Tempo de bootstrap do `full-stack` (Docker + Prisma + NestJS)]** → Manter imagem `postgres:16-alpine` com `tmpfs` e flags de performance (`fsync=off`), compilar o backend apenas quando `dist/main.js` estiver ausente ou via script explícito, e permitir rodar `test:e2e:mocked` em segundos durante iteração rápida.
- **[Dependência do `LoginPage` no `GET /api/health`]** → A fixture `mocked.ts` deve sempre registrar um stub padrão `200 OK` para `**/api/health`, sobrescritível nos testes específicos do `ServerWakeupDialog`.
- **[Divergência de formato nos mocks dos módulos secundários]** → Tipar os payloads dos handlers em `e2e/fixtures/mocks/` reutilizando os tipos TypeScript existentes em `frontend/src/features/**`, reduzindo drift de contrato mesmo na camada mockada.
