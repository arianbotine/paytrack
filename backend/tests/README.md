# Testes E2E - PayTrack Backend

Esta documentação descreve a arquitetura de execução, helpers, factories e convenções dos testes End-to-End (E2E) do backend do PayTrack.

## Visão Geral do Runtime Efêmero

A suíte E2E é totalmente autônoma e não depende do banco de desenvolvimento (`paytrack-db`), de `backend/.env` nem de variáveis `DATABASE_URL` exportadas no shell:

- **Provisionamento automático**: o `globalSetup` (`tests/helpers/global-setup.ts`) sobe automaticamente um container efêmero `postgres:16-alpine` via `@testcontainers/postgresql` em porta aleatória livre, com armazenamento em memória (`tmpfs` em `/var/lib/postgresql/data`) e flags otimizadas para banco efêmero (`fsync=off`, `synchronous_commit=off`, `full_page_writes=off`).
- **Migrações versionadas reais**: o `globalSetup` garante que o Prisma Client está gerado (`npx prisma generate` se ausente), cria um banco template exclusivo da execução (`paytrack_e2e_template_<id>`) e aplica `npx prisma migrate deploy` uma única vez.
- **Isolamento por banco clonado**: cada chamada a `setupE2ETest()` clona um banco dedicado (`e2e_<uuid>`) via `CREATE DATABASE ... TEMPLATE` a partir do template migrado e aponta `DATABASE_URL` e `DIRECT_DATABASE_URL` exclusivamente para ele. Ao final do contexto, `teardownE2ETest()` fecha a aplicação/Prisma, remove o banco via `DROP DATABASE IF EXISTS ... WITH (FORCE)` e restaura `process.env`.
- **Ambiente autocontido**: `tests/helpers/e2e-env.ts` (carregado via `setupFiles` e no `globalSetup`) força `NODE_ENV=test` e define defaults determinísticos (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `DATABASE_CONNECTION_LIMIT`, `DATABASE_POOL_TIMEOUT`, `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`). No `AppModule`, `ConfigModule.forRoot` ignora `backend/.env` quando `NODE_ENV === 'test'`.
- **Execução sequencial**: `npm run test:e2e` executa o Jest com `--runInBand` e `maxWorkers: 1` (timeout padrão de `30000` ms) para evitar condições de corrida.
- **Limpeza garantida**: o `globalTeardown` encerra e remove o container efêmero ao término da execução (e o sidecar Ryuk do Testcontainers garante a remoção mesmo sob interrupções abruptas).

### Pré-requisito de Runtime

- **Modo padrão (efêmero)**: Docker daemon ativo localmente.
- **Modo opt-in externo (CI / servidor dedicado)**: defina `E2E_EXTERNAL_DATABASE_URL` apontando para uma instância PostgreSQL 16 dedicada para testes. Nesse modo, nenhum container é iniciado; apenas o banco template e os bancos isolados por contexto são criados e removidos ao final, sem parar o servidor externo.

## Execução dos Testes

### Suíte completa

```bash
cd backend
npm run test:e2e
```

Ou a partir da raiz do monorepo:

```bash
make tests
```

### Subconjunto / arquivo específico

```bash
cd backend
npm run test:e2e -- health-get
npm run test:e2e -- payments
npm run test:e2e -- "health-get|auth-refresh"
```

### Modo com instância PostgreSQL externa (opt-in)

```bash
cd backend
E2E_EXTERNAL_DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/postgres" npm run test:e2e
```

### Detecção de handles abertos

```bash
cd backend
npm run test:e2e -- health-get --detectOpenHandles
```

## Estrutura de Diretórios

```text
backend/tests/
├── jest-e2e.json                  # Configuração Jest E2E (globalSetup/Teardown, setupFiles, maxWorkers: 1)
├── README.md                      # Esta documentação
├── __mocks__/
│   └── better-auth-config.mock.ts # Mock de better-auth para ambiente CommonJS do Jest
├── helpers/
│   ├── e2e-env.ts                 # Bootstrap determinístico de env e derivação pura de URLs
│   ├── e2e-database.helper.ts     # Operações DDL administrativas isoladas no banco postgres
│   ├── global-setup.ts            # Startup do container efêmero (ou externo) e migrate deploy no template
│   ├── global-teardown.ts         # Limpeza do container efêmero ou banco template externo
│   ├── test-setup.helper.ts       # setupE2ETest() e teardownE2ETest() por contexto
│   ├── auth.helper.ts             # createAuthenticatedUser()
│   └── index.ts                   # Barrel export dos helpers de teste
├── factories/
│   ├── category.factory.ts
│   ├── customer.factory.ts
│   ├── payable.factory.ts
│   ├── payment.factory.ts
│   ├── receivable.factory.ts
│   ├── tag.factory.ts
│   ├── vendor.factory.ts
│   └── index.ts
└── e2e/                           # Specs *.e2e-spec.ts organizados por módulo/domínio
```

## Quick Start para Novos Testes

```typescript
import { INestApplication } from '@nestjs/common';
import request = require('supertest');
import { PrismaService } from '../../../src/infrastructure/database/prisma.service';
import {
  setupE2ETest,
  teardownE2ETest,
  createAuthenticatedUser,
} from '../../helpers';
import { CategoryFactory } from '../../factories';

describe('Categories - GET (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let testSchema: string;
  let accessToken: string;
  let organizationId: string;

  beforeAll(async () => {
    const context = await setupE2ETest();
    app = context.app;
    prisma = context.prisma;
    testSchema = context.testSchema;

    const auth = await createAuthenticatedUser(app, prisma);
    accessToken = auth.accessToken;
    organizationId = auth.organizationId;
  });

  afterAll(async () => {
    await teardownE2ETest({ app, prisma, testSchema });
  });

  it('deve listar categorias da organização autenticada', async () => {
    const factory = new CategoryFactory(prisma);
    await factory.create({
      organizationId,
      name: 'Despesas Operacionais',
      type: 'PAYABLE',
    });

    const response = await request(app.getHttpServer())
      .get('/api/categories')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(response.body).toHaveLength(1);
    expect(response.body[0].name).toBe('DESPESAS OPERACIONAIS');
  });
});
```

## Helpers Disponíveis

- `setupE2ETest()`: clona um banco isolado a partir do template migrado, configura `DATABASE_URL`/`DIRECT_DATABASE_URL`, inicializa a aplicação NestJS com prefixo `/api` e `ValidationPipe` global, retornando `{ app, prisma, testSchema }`.
- `teardownE2ETest({ app, prisma, testSchema })`: desconecta Prisma, fecha a aplicação, remove o banco isolado via `DROP DATABASE ... WITH (FORCE)` e restaura `process.env`.
- `createAuthenticatedUser(app, prisma, options?)`: cria organização, usuário com role (`OWNER`, `ADMIN`, `ACCOUNTANT`, `VIEWER`) e flag opcional `isSystemAdmin`, realiza login em `/api/auth/login` e retorna `{ organizationId, userId, email, password, accessToken }`.

## Convenções e Boas Práticas

1. **Rotas reais com prefixo `/api`**: o `setupE2ETest()` registra `app.setGlobalPrefix('api')`.
2. **Isolamento multi-tenant**: crie duas organizações com `createAuthenticatedUser()` e valide que uma organização não acessa nem altera recursos da outra.
3. **Validação em múltiplas camadas**: valide status HTTP, contrato da resposta e persistência real no banco via `prisma`.
4. **Precisão financeira**: valide valores monetários (`Decimal(15,2)`) e arredondamento exato.
5. **Fronteiras HTTP externas**: módulos que chamam serviços externos (como `ai-query`) devem simular a fronteira HTTP com `jest.spyOn(global, 'fetch')` e restaurar sempre via `jest.restoreAllMocks()` em `afterEach`.
6. **Sem código morto nem mocks de banco**: utilize sempre o banco efêmero real e as factories existentes.

## Troubleshooting

- **Docker daemon indisponível**: inicie o serviço Docker localmente ou informe `E2E_EXTERNAL_DATABASE_URL` apontando para uma instância PostgreSQL dedicada para testes.
- **Falha em migrações no `globalSetup`**: verifique os arquivos em `backend/prisma/migrations/`; o `globalSetup` executa `npx prisma migrate deploy` contra um banco vazio e remove o container efêmero automaticamente em caso de erro.
- **Handles abertos no Jest**: garanta `await teardownE2ETest({ app, prisma, testSchema })` no `afterAll` e use `npm run test:e2e -- <filtro> --detectOpenHandles` para investigar.
