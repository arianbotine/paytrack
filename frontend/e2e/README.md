# Frontend E2E (Playwright)

Suíte E2E híbrida do `frontend/` com dois projetos independentes configurados em `frontend/e2e/playwright.config.ts` (com dependências isoladas em `frontend/e2e/package.json`):

- **`mocked`**: executa apenas o Vite em porta dedicada (`5175`) interceptando chamadas HTTP via `page.route()`. Não exige Docker nem backend rodando.
- **`full-stack`**: provisiona PostgreSQL efêmero (`postgres:16-alpine` em `tmpfs` via Testcontainers), aplica `prisma migrate deploy`, carrega seed determinístico (`Org Alpha`, `Org Beta`, usuário padrão e admin), sobe o backend NestJS (`3100`) e o Vite (`5174`), e encerra tudo no teardown sem tocar no banco local de desenvolvimento.

## Comandos

Execute a partir de `frontend/`:

```bash
# Instalar dependências isoladas de E2E (necessário uma vez ou após alterações no lockfile de e2e/)
npm run test:e2e:install

# Suíte completa (mocked + full-stack)
npm run test:e2e

# Apenas projeto mocked (rápido, sem Docker)
npm run test:e2e:mocked

# Apenas projeto full-stack (API real + Postgres efêmero)
npm run test:e2e:full

# Modo interativo do Playwright UI
npm run test:e2e:ui
```

## Banco PostgreSQL Externo (Opcional / CI)

Para usar uma instância PostgreSQL já disponível em vez de subir um container via Testcontainers, informe `E2E_EXTERNAL_DATABASE_URL`:

```bash
E2E_EXTERNAL_DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/postgres" npm run test:e2e:full
```

O runtime cria um banco temporário isolado (`paytrack_fe_e2e_<timestamp>`) nessa instância e remove apenas esse banco ao encerrar.

## Convenção de Seletores

1. Priorize seletores semânticos: `getByRole`, `getByLabel`, `getByText`.
2. Use `data-testid` apenas nos pontos ambíguos de componentes MUI (`confirm-dialog`, `server-wakeup-dialog`, `global-notification`, `organization-switcher-dialog`).

## Como Promover um Spec de `mocked` para `full-stack`

1. Mova o arquivo de `frontend/e2e/specs/mocked/` para `frontend/e2e/specs/full-stack/`.
2. Troque o import da fixture de `../../fixtures/mocked.ts` para `../../fixtures/full-stack.ts`.
3. Substitua `seedMockAuthSession` e `registerMocks(...)` pela criação de massa real via fixture `apiData`.
4. Mantenha os mesmos Page Objects (`frontend/e2e/pages/`) e asserções de UI.

