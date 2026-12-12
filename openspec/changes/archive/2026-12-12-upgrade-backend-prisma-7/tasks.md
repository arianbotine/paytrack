# Tasks

## 1. Dependências, configuração Prisma 7 e geração do client

- [x] 1.1 Atualizar `backend/package.json` fixando `prisma@^7.10.1`, `@prisma/client@^7.10.1`, `@prisma/adapter-pg@^7.10.1`, `pg`, `dotenv` e `@types/pg`, remover o bloco legado `"prisma": { "seed": ... }` e executar `npm install` em `backend/`, verificando no `package-lock.json` que nenhuma dependência da linha `8.x` foi resolvida.
- [x] 1.2 Atualizar `backend/prisma/schema.prisma` para `provider = "prisma-client"`, `output = "../src/generated/prisma"` e `moduleFormat = "cjs"`, removendo `url` e `directUrl` do bloco `datasource db`, e verificar a sintaxe executando `npx prisma validate` após criar a configuração.
- [x] 1.3 Criar `backend/prisma.config.ts` configurando `schema`, `migrations.path` e `datasource.url` (`DIRECT_DATABASE_URL || DATABASE_URL`) com carregamento de `dotenv` guardado por `process.env.NODE_ENV !== 'test'`, e verificar que `npx prisma validate` e `npx prisma generate` geram `backend/src/generated/prisma/client.ts` sem erros.
- [x] 1.4 Adicionar `backend/src/generated/prisma/` às exclusões de `.gitignore`, `backend/.eslintrc.cjs` (`ignorePatterns`) e `.sonarcloud.properties` (`sonar.exclusions`), verificando com `git status` que os arquivos gerados não aparecem como rastreáveis.

## 2. Barrel centralizado, fábrica de pool Free Tier e camada de banco

- [x] 2.1 Criar `backend/src/infrastructure/database/prisma-client.ts` re-exportando `PrismaClient`, `Prisma`, `Decimal` (`Prisma.Decimal`), enums e tipos de modelos a partir de `../../generated/prisma/client`, verificando tipagem com `npx tsc --noEmit` no módulo de banco.
- [x] 2.2 Criar `backend/src/infrastructure/database/prisma-adapter.factory.ts` com pool `pg.Pool` singleton compartilhado (vinculado à `DATABASE_URL` ativa e resetável via `closeSharedPool()`), configurando `max` (`DATABASE_CONNECTION_LIMIT`, default `5`), `idleTimeoutMillis: 30_000`, `connectionTimeoutMillis` (`DATABASE_POOL_TIMEOUT * 1000`, default `30_000`), listener `pool.on('error')` sem crash e suporte a SSL, adicionando teste unitário em `prisma-adapter.factory.spec.ts` cobrindo defaults, reuso de pool, handler de erro ocioso e reset entre URLs distintas (`npm test -- --runInBand prisma-adapter.factory.spec.ts`).
- [x] 2.3 Refatorar `backend/src/infrastructure/database/prisma.service.ts` para instanciar `super({ adapter, log })` via `prisma-adapter.factory.ts` (removendo injeção de `connection_limit`/`pool_timeout`/`keepalives` na URL e a opção `datasources`) e encerrar o pool compartilhado em `onModuleDestroy()`, verificando que `PrismaService` compila sem erros.
- [x] 2.4 Atualizar `backend/src/infrastructure/database/better-auth-database.adapter.ts` para reutilizar a fábrica de pool/adapter compartilhado com inicialização sob demanda (sem `new PrismaClient()` avulso no top-level) e adicionar carregamento condicional de `dotenv` (`process.env.NODE_ENV !== 'test'`) no início de `backend/src/main.ts` antes do import de `socialAuthMiddleware`, verificando o boot local sem erro de `DATABASE_URL` ausente.

## 3. Migração de imports (`@prisma/client` e `Decimal`) e tratamento de erros `P2002`

- [x] 3.1 Atualizar `backend/src/shared/utils/prisma-error-handler.ts` para centralizar `extractUniqueConstraintFields(error)` suportando tanto `error.meta.target` quanto `error.meta.driverAdapterError.cause.constraint.fields` (removendo aspas), atualizar `backend/src/infrastructure/database/repositories/organizations.repository.ts` para reutilizar esse extrator, e adicionar/executar teste unitário cobrindo ambos os formatos de erro `P2002` (`npm test -- --runInBand prisma-error-handler.spec.ts`).
- [x] 3.2 Migrar os 10 imports removidos de `@prisma/client/runtime/library` (`money.utils.ts`, `serialization.interceptor.ts`, `account.utils.ts` e calculadores/use-cases) para `Decimal` do barrel `prisma-client.ts`, verificando com testes unitários (`npm test -- --runInBand account.utils.spec.ts`) que `instanceof Decimal` e conversões monetárias seguem íntegros.
- [x] 3.3 Atualizar todos os demais imports de `@prisma/client` em `backend/src/` (infrastructure, repositories, modules, shared) e `backend/tests/` (specs e factories) para o barrel `prisma-client.ts` via imports relativos, verificando com `git grep "@prisma/client"` que não restam referências legadas em `backend/src/` ou `backend/tests/`.
- [x] 3.4 Executar `cd backend && npm run build` (SWC) e `cd backend && npm test -- --runInBand`, verificando compilação limpa em `dist/` (incluindo `dist/generated/prisma`) e 100% de aprovação na suíte unitária.

## 4. Runtime E2E, Dockerfiles, Makefile e documentação

- [x] 4.1 Atualizar `backend/tests/helpers/global-setup.ts` para checar a existência do client gerado em `src/generated/prisma/client.ts` (em vez de `node_modules/.prisma/client/index.js`) e migrar `backend/tests/helpers/e2e-database.helper.ts` de `new PrismaClient({ datasources })` para `pg.Client` direto, verificando que um arquivo E2E isolado (`npm run test:e2e -- tests/e2e/users/users-post.e2e-spec.ts`) executa do zero sem banco local ativo.
- [x] 4.2 Atualizar `backend/Dockerfile` (Render) e `Dockerfile` raiz (Railway) copiando `prisma.config.ts` antes de `prisma generate`, removendo `node node_modules/@prisma/engines/scripts/postinstall.js` e removendo `COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma`, verificando o build da imagem com `docker build -f backend/Dockerfile backend` (ou inspeção sintática/dry-run caso Docker não esteja disponível).
- [x] 4.3 Atualizar a checagem de instalação do Prisma no alvo `setup` do `Makefile` (removendo dependência rígida de `prisma_schema_build_bg.wasm` se alterada no Prisma 7) e revisar `.github/instructions/database-schema.md` / `backend/.env.example` caso alguma instrução mencione `prisma-client-js`, `node_modules/.prisma` ou `directUrl` no `schema.prisma`, verificando `make generate` e `git diff`.

## 5. Verificação integrada ponta a ponta

- [x] 5.1 Executar a suíte E2E completa (`cd backend && npm run test:e2e`) validando migrações via `prisma.config.ts`, isolamento entre contextos com pool compartilhado, mensagens `P2002`, serialização de `Decimal` e todas as consultas `$queryRaw` de `dashboard` e `reports`, ajustando eventuais divergências de tipo do driver `pg` antes de concluir.
- [x] 5.2 Executar validação final de qualidade sem autofix (`cd backend && npx eslint "{src,tests}/**/*.ts"` e `cd backend && npm run build`), confirmando zero erros de lint, build SWC limpo e ausência de arquivos gerados ou alterações fora de escopo em `git status`.

## Workflow follow-up

- Após a conclusão da implementação e aprovação dos testes, arquivar a change com `/openspec-archive` para sincronizar as delta specs em `openspec/specs/`.
