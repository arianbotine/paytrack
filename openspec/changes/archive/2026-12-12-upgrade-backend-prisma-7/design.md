# Design

## Context

Veja `proposal.md` para motivação e escopo. O `backend/` é uma API NestJS 11 compilada com **SWC em CommonJS** (`backend/nest-cli.json`, `backend/.swcrc`), testada com `ts-jest` (unitários e E2E com `@testcontainers/postgresql`) e implantada em containers Docker no **Render Free Tier (512 MB RAM, spin-down após 15 min)** conectando ao **Neon Free Tier (scale-to-zero após 5 min, URL `-pooler` em runtime e URL direta para migrações)**. O `frontend/` roda estaticamente no Vercel sem contato com o banco.

Restrições verificadas no repositório que moldam o desenho:
- `backend/.swcrc` não declara `paths` e nenhum arquivo em `backend/src/` usa aliases (`@/*`, `@infrastructure/*`); o código usa imports relativos.
- `backend/src/main.ts` importa `socialAuthMiddleware` → `better-auth.config.ts` → `better-auth-database.adapter.ts` no carregamento do módulo, antes do `ConfigModule.forRoot()`.
- 72 arquivos em `backend/` importam de `@prisma/client` e 10 arquivos importam `Decimal` de `@prisma/client/runtime/library` (incluindo checagens `instanceof Decimal` em `MoneyUtils` e `SerializationInterceptor`).
- `PrismaErrorHandler` e `OrganizationsRepository` inspecionam `error.meta?.target` para montar mensagens de conflito `P2002` em português.
- Repositories analíticos (`dashboard`, `reports`) executam múltiplas consultas `$queryRaw` com `SUM`, `COUNT`, `::date` e `DECIMAL`.
- `backend/Dockerfile`, `Dockerfile` raiz, `Makefile` e `backend/tests/helpers/global-setup.ts` assumem a presença de `@prisma/engines` e `node_modules/.prisma/client`.

## Goals / Non-Goals

**Goals:**
- Migrar o runtime e a CLI do Prisma para `7.10.1` usando o gerador Rust-free (`prisma-client`) em CommonJS com `@prisma/adapter-pg`.
- Garantir estabilidade operacional no combo Render Free Tier + Neon Free Tier (pool único compartilhado, proteção contra crash em suspensão do Neon, liberação rápida de conexões ociosas e tolerância ao cold start).
- Preservar 100% do isolamento multi-tenant, precisão `Decimal(15,2)`, mensagens de erro em português, contratos HTTP e isolamento da suíte E2E.
- Manter o build SWC (`npm run build`), testes unitários (`npm test -- --runInBand`), E2E (`npm run test:e2e`) e builds Docker funcionando sem alterações em `frontend/`, `bff-mobile/` ou `mobile/`.

**Non-Goals:**
- Migrar o backend para ESM (`"type": "module"`).
- Alterar tabelas, colunas, índices ou migrações SQL existentes em `backend/prisma/migrations/`.
- Refatorar os módulos de negócio além da atualização dos imports de tipos/enums/`Decimal`.

## Decisions

### 1. Versão alvo pinada em `^7.10.1` (não `latest`)
- **Decisão:** Instalar explicitamente `prisma@^7.10.1`, `@prisma/client@^7.10.1` e `@prisma/adapter-pg@^7.10.1`, além de `pg`, `@types/pg` e `dotenv`.
- **Justificativa:** No npm atual, `prisma@latest` aponta para `8.0.0-rc.43`, enquanto `7.10.1` é a versão GA estável da linha 7 e a última linha coberta pelas peerDependencies de `better-auth@^1.7.30` (`^5 || ^6 || ^7`) e compatível com `Node v22.13.1`.
- **Alternativas consideradas:**
  - *Prisma 8 RC:* descartado por instabilidade (RC), incompatibilidade com `better-auth` e exigência de Node 22.18+.
  - *Manter Prisma 6.19.3:* mantém o Query Engine em Rust, maior uso de RAM/imagem no Render Free Tier e sem evolução de features.

### 2. Gerador `prisma-client` com `moduleFormat = "cjs"` e saída em `src/generated/prisma`
- **Decisão:** Configurar `backend/prisma/schema.prisma` com:
  ```prisma
  generator client {
    provider     = "prisma-client"
    output       = "../src/generated/prisma"
    moduleFormat = "cjs"
  }
  ```
  e remover `url`/`directUrl` do bloco `datasource db`.
- **Justificativa:** `moduleFormat = "cjs"` gera artefatos CommonJS compatíveis diretamente com `tsconfig.json` (`"module": "commonjs"`), SWC (`.swcrc`) e `ts-jest`, evitando migração invasiva do NestJS para ESM. Colocar a saída dentro de `src/generated/prisma` faz o `nest build` (SWC) compilar automaticamente o client para `dist/generated/prisma`, simplificando o stage `production` dos Dockerfiles.
- **Alternativas consideradas:**
  - *Migrar o backend para ESM:* alto risco com decorators do NestJS, SWC, Jest e dependências CommonJS.
  - *Gerar fora de `src/` (ex.: `backend/generated/prisma`):* exigiria ajustar `rootDir`/`outDir` do Nest/SWC e cópia manual adicional no Dockerfile.

### 3. Barrel centralizado `prisma-client.ts` consumido via imports relativos
- **Decisão:** Criar `backend/src/infrastructure/database/prisma-client.ts` re-exportando `PrismaClient`, `Prisma`, `Decimal` (alias para `Prisma.Decimal`), enums (`AccountStatus`, `UserRole`, `PaymentMethod`, `CategoryType`, `AuditAction`) e tipos de modelos a partir de `../../generated/prisma/client`. Atualizar os ~72 arquivos do backend para importar via caminho relativo desse barrel (ou de `shared` onde já re-exportado).
- **Justificativa:** `backend/.swcrc` não mapeia path aliases; imports relativos garantem compatibilidade imediata com SWC, `tsc`, Jest unitário e Jest E2E sem alterar o pipeline de build. O barrel também concentra o único ponto de acoplamento com o diretório gerado (facilitando futuras atualizações) e garante uma única referência de `Decimal` (`Prisma.Decimal`) para que `instanceof Decimal` em `MoneyUtils` e `SerializationInterceptor` nunca divirja entre módulos.
- **Alternativas consideradas:**
  - *Configurar path alias `@generated/*` no `.swcrc`, `tsconfig.json` e ambos os Jests:* adiciona fragilidade de resolução em runtime compilado pelo SWC (`dist/`).
  - *Importar `../../generated/prisma/client` diretamente em 72 arquivos:* espalha o caminho do gerador por toda a base.

### 4. `@prisma/adapter-pg` com `pg.Pool` único compartilhado (Render Free + Neon Free)
- **Decisão:** Criar `backend/src/infrastructure/database/prisma-adapter.factory.ts` gerenciando um `pg.Pool` singleton compartilhado por processo (reinicializável em teardown de testes) usado tanto pelo `PrismaService` quanto por `better-auth-database.adapter.ts`:
  - `connectionString`: `process.env.DATABASE_URL` (URL `-pooler` do Neon em produção; sem anexar `connection_limit`/`pool_timeout`/`keepalives` na query string).
  - `max`: `Number.parseInt(process.env.DATABASE_CONNECTION_LIMIT || '5', 10)` — conservador para 512 MB RAM e cota de conexões.
  - `idleTimeoutMillis`: `30_000` (30s) — fecha conexões ociosas antes do auto-suspend de 5 min do Neon, evitando sockets zumbis e economia de compute hours no plano gratuito.
  - `connectionTimeoutMillis`: `Number.parseInt(process.env.DATABASE_POOL_TIMEOUT || '30', 10) * 1000` — folga para absorver cold start simultâneo de Render + Neon (1–5s+) sem falhar prematuramente.
  - `pool.on('error', (err) => logger.warn(...))` — **obrigatório** para evitar crash por `Unhandled 'error' event` quando o Neon suspende conexões TCP ociosas enquanto o Render ainda está ativo.
  - `PrismaService.onModuleDestroy()` executa `await this.$disconnect()` e encerra o pool compartilhado (`await closeSharedPool()`).
- **Justificativa:** O backend roda em servidor Node.js persistente (Docker no Render), não em funções serverless/edge. TCP nativo via `pg.Pool` oferece melhor latência que WebSockets e mantém 100% de paridade entre produção (Neon), dev local (Docker Compose) e E2E (Testcontainers). Compartilhar o pool entre `PrismaService` e `better-auth` evita dobrar conexões e memória no container de 512 MB.
- **Alternativas consideradas:**
  - *`@prisma/adapter-neon` (WebSockets):* pensado para Edge/Serverless; adiciona dependência `ws`/overhead em servidor persistente e diverge do Postgres TCP local/E2E.
  - *Manter dois pools separados (app + `better-auth`):* desperdiça memória e conexões no Free Tier e complica o teardown de conexões nos testes E2E.

### 5. Carregamento controlado de `.env` (`prisma.config.ts`, `main.ts` e `better-auth`)
- **Decisão:**
  - Criar `backend/prisma.config.ts` carregando `dotenv.config()` **apenas quando `process.env.NODE_ENV !== 'test'`** e configurando `datasource.url = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL`.
  - No topo de `backend/src/main.ts` (antes dos imports de módulos da aplicação, ou imediatamente após `dns.setDefaultResultOrder`), carregar `dotenv.config()` somente quando `process.env.NODE_ENV !== 'test'`, garantindo que `process.env.DATABASE_URL` já esteja populada antes de `socialAuthMiddleware` → `better-auth.config.ts`.
  - Em `better-auth-database.adapter.ts`, obter o client/adapter via inicialização sob demanda (lazy getter ou fábrica que cria o `PrismaClient` no primeiro acesso/chamada de `createBetterAuthPrismaAdapter`), reutilizando o pool compartilhado da fábrica.
- **Justificativa:** O Prisma 7 removeu o carregamento implícito de `.env`. Ao mesmo tempo, a spec `backend-e2e-runtime` proíbe que `backend/.env` vaze para `npm run test:e2e`. A guarda `NODE_ENV !== 'test'` satisfaz ambos os cenários (dev local com `npm run start:dev` sem `make up` e E2E isolado).

### 6. Extrator unificado de campos de constraint `P2002`
- **Decisão:** Adicionar um método utilitário `PrismaErrorHandler.extractUniqueConstraintFields(error)` em `backend/src/shared/utils/prisma-error-handler.ts` que:
  1. Verifica `error.meta?.target` (array de strings) se presente.
  2. Caso ausente, inspeciona `error.meta?.driverAdapterError?.cause?.constraint?.fields` (formato emitido pelo `@prisma/adapter-pg`), normalizando eventuais aspas (`"`/`'`).
  3. Reutilizar esse extrator em `PrismaErrorHandler.getUniqueConstraintMessage` e em `OrganizationsRepository.isDocumentUniqueError`.
- **Justificativa:** Elimina duplicação e previne regressão silenciosa nas mensagens de conflito em português (`document`, `email`, `name`, `name`+`type`).

### 7. Infraestrutura E2E, Docker, Makefile e exclusões de qualidade
- **`backend/tests/helpers/e2e-database.helper.ts`:** Substituir `new PrismaClient({ datasources: { db: { url } } })` por `pg.Client` direto (já que `pg` é dependência de runtime) para executar `CREATE DATABASE`, `DROP DATABASE ... WITH (FORCE)` e `pg_terminate_backend`. É mais rápido, evita depender do client gerado para operações administrativas e dispensa criar pools descartáveis.
- **`backend/tests/helpers/global-setup.ts`:** Alterar `ensurePrismaClientGenerated()` para checar `src/generated/prisma/client.ts` em vez de `node_modules/.prisma/client/index.js`.
- **`backend/Dockerfile` e `Dockerfile` raiz:**
  - Copiar `prisma.config.ts` junto com `prisma/` no stage `builder` antes de `./node_modules/.bin/prisma generate`.
  - Remover `node node_modules/@prisma/engines/scripts/postinstall.js`.
  - Remover `COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma` no stage `production` (o client compilado já reside em `dist/generated/prisma`).
- **`Makefile`:** Atualizar a verificação do alvo `setup` (linha 61) caso `prisma_schema_build_bg.wasm` não exista na estrutura do pacote `prisma@7`, validando a presença do binário `.bin/prisma` e do pacote `prisma` instalado.
- **Exclusões do código gerado (`backend/src/generated/prisma/`):** Adicionar em `.gitignore`, `backend/.eslintrc.cjs` (`ignorePatterns`) e `.sonarcloud.properties` (`sonar.exclusions`).
- **`backend/package.json`:** Remover o bloco obsoleto `"prisma": { "seed": ... }` (e o script `db:seed` se apontar para arquivo inexistente, ou manter apenas após conferência).

## Risks / Trade-offs

- **[Diferenças de tipagem em `$queryRaw` sob `@prisma/adapter-pg`]** → O driver `pg` pode retornar colunas `COUNT`/`SUM`/`NUMERIC`/`DATE` com tipos sutis diferentes do engine Rust (`string` vs `bigint`/`Decimal`, timezone em `@db.Date`). **Mitigação:** Executar toda a suíte E2E (especialmente `dashboard-get`, `reports-account-ranking`, `reports-installment-items` e relatórios de pagamentos/pendentes) e ajustar explicitamente conversões nos repositories analíticos se alguma divergência aparecer.
- **[`sslmode=require` no Neon com `pg` v8+]** → Versões recentes de `pg`/`pg-connection-string` tratam `sslmode=require` com avisos ou validação estrita de CA dependendo da string de conexão do Neon. **Mitigação:** Validar a conexão com `sslmode=require` e documentar/tratar parâmetros SSL de forma explícita na fábrica de adapter caso necessário, sem enfraquecer TLS em produção.
- **[`instanceof Decimal` em `SerializationInterceptor` e `MoneyUtils`]** → Se houver import misto entre `decimal.js` avulso e `Prisma.Decimal` do client gerado, `instanceof` retorna `false` e valores financeiros vêm serializados como objeto interno. **Mitigação:** Exportar um único `Decimal = Prisma.Decimal` no barrel `prisma-client.ts` e cobrir com testes unitários (`account.utils.spec.ts`, `money.utils`) e E2E.
- **[Vazamento de pool entre contextos E2E]** → Como o pool será compartilhado dentro do processo e os testes E2E trocam `process.env.DATABASE_URL` por contexto sequencial (`setupE2ETest` / `teardownE2ETest`), um singleton que não seja limpo entre contextos apontaria para o banco descartado do teste anterior! **Mitigação:** Na fábrica de pool compartilhado, vincular o pool à `DATABASE_URL` atual (ou encerrar e limpar a referência no `closeSharedPool()` chamado pelo `PrismaService.onModuleDestroy()` / `teardownE2ETest`), garantindo que cada contexto E2E abra um pool novo para o seu banco isolado e o feche ao terminar.
- **[Memória durante build Docker no Render Free Tier]** → A instalação de dependências + `prisma generate` + `nest build` roda sob limites de memória do builder. **Mitigação:** Manter build multi-stage com `npm ci --ignore-scripts` e limpeza de cache; caso o build apresente pressão de heap, adicionar `NODE_OPTIONS="--max-old-space-size=400"` no stage `builder`.

## Migration Plan

1. Aplicar as mudanças em branch de desenvolvimento, executar `npx prisma generate`, `npm run build`, `npm test -- --runInBand` e `npm run test:e2e`.
2. Validar o build das imagens Docker (`backend/Dockerfile` e `Dockerfile` raiz) localmente para confirmar ausência de referências a `node_modules/.prisma` ou `@prisma/engines`.
3. Nenhuma migração SQL nova precisa ser aplicada em produção no Neon (schema de banco inalterado). Apenas confirmar que `DATABASE_URL` (com `-pooler`) e `DIRECT_DATABASE_URL` (sem `-pooler`) permanecem configuradas no Render e no ambiente local de quem executa migrações manuais.
4. Após deploy no Render Free Tier, validar `/api/health`, login tradicional + OAuth (`better-auth`), criação/listagem de contas (valores `Decimal`), conflitos `P2002` (mensagens em português) e comportamento após período de inatividade (> 5 min para validar suspensão/reativação do Neon).
5. **Rollback:** Como não há alteração de schema ou migração destrutiva no banco de dados, rollback consiste simplesmente em reverter o commit/imagem anterior no Render.
