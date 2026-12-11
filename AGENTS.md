# AGENTS.md

Ponto de entrada compartilhado e neutro de agente para o repositório **PayTrack**. Este arquivo reúne o mapa do monorepo, guardrails universais, comandos de validação e o índice canônico das rules e guias de domínio. Instruções mais próximas do arquivo alterado e pedidos explícitos do usuário prevalecem quando aplicáveis.

## Mapa do monorepo

PayTrack é um monorepo financeiro multi-tenant com stacks distintas por pacote:

| Caminho            | Responsabilidade                                            |
| ------------------ | ----------------------------------------------------------- |
| `backend/`         | API NestJS e Prisma                                         |
| `bff-mobile/`      | BFF NestJS consumido pelo aplicativo móvel                  |
| `frontend/`        | Aplicação web React + Vite                                  |
| `mobile/`          | Aplicativo Expo / React Native                              |
| `ai-query-engine/` | Serviço Python / FastAPI para consultas em linguagem natural |
| `backend/prisma/`  | Schema e migrações PostgreSQL                               |

- **Ambiente base:** Node.js 22+ e npm 11+ para os pacotes JavaScript.
- **Fonte de verdade:** consulte `package.json`, `README.md`, configurações locais, código e testes atuais para scripts, versões e contratos.

## Princípios universais

Valem para toda alteração em qualquer pacote:

- **Escopo e preservação:** preserve o escopo da tarefa e alterações preexistentes; não reverta nem reformate mudanças alheias.
- **Reuso antes de abstração:** procure padrões ou utilitários já usados no pacote antes de introduzir abstrações ou dependências novas.
- **Idioma voltado ao usuário:** mensagens de erro e textos exibidos ao usuário devem seguir o português e os padrões existentes no pacote.
- **Segredos e dados sensíveis:** não registre nem inclua em código, testes ou documentação tokens, senhas reais, dados pessoais ou segredos. Credenciais de seed são exclusivamente locais e não representam produção.

## Operações com efeitos colaterais

Prefira builds, testes unitários e checagens de tipos que não alterem banco, dependências ou dados locais. Nunca execute comandos destrutivos como validação rotineira sem confirmar que os dados são descartáveis ou obter autorização:

- `make up` → executa `make db-sync` (`prisma db push --accept-data-loss`).
- `make migrate` → depende de `make reset` (`docker compose down -v`, removendo volumes antes de migrar).
- `make reset`, `make clean`, `make setup-force` e comandos de deploy/atualização → podem apagar dados, dependências ou alterar ambientes. Inspecione o alvo no `Makefile` antes de executar.

## Índice de rules (`.agents/rules/`)

Este arquivo atua como **índice canônico** das rules modulares em `.agents/rules/`. Agentes que não carregam `.agents/rules/` automaticamente devem ler e seguir as rules aplicáveis ao escopo da tarefa antes de editar. Ao adicionar, renomear ou remover uma rule em `.agents/rules/`, mantenha esta tabela atualizada:

| Rule                                                                        | Ativação / Escopo                   | Foco                                                                             |
| --------------------------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------- |
| [code-comments.md](.agents/rules/code-comments.md)                          | `always_on` (todo o repositório)    | Evitar comentários inline no código; usar TSDoc/docstrings apenas quando preciso |
| [multi-tenancy-and-financial.md](.agents/rules/multi-tenancy-and-financial.md) | Sob demanda (endpoints, dados, valores e datas) | Isolamento por `organizationId` e contratos financeiros (`Decimal(15,2)`, UTC/ISO) |
| [backend-architecture.md](.agents/rules/backend-architecture.md)            | `backend/src/**`                    | Convivência entre módulos refatorados e legados sem migrações incidentais        |
| [database-migrations.md](.agents/rules/database-migrations.md)              | Sob demanda (schema e migrações)    | Revisão do `schema.prisma`, migrações versionadas e proibição de `db push`       |
| [ai-query-engine-security.md](.agents/rules/ai-query-engine-security.md)    | `ai-query-engine/**`                | Validações de SQL, isolamento por organização e proibição de SQL arbitrário      |

## Validação

Execute primeiro a verificação mais específica para os arquivos alterados. Não afirme que testes passaram sem executá-los nem amplie a suíte sem necessidade após passar a validação relevante.

| Área            | Comandos                                                                                                    |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| Backend         | `cd backend && npm run build`; testes: `npm test -- --runInBand`; E2E: `npm run test:e2e`                   |
| BFF             | `cd bff-mobile && npm run build`                                                                            |
| Frontend        | `cd frontend && npm run build`                                                                              |
| Mobile          | `cd mobile && npm run ts:check`; lint: `npm run lint`                                                       |
| AI Query Engine | Consulte `ai-query-engine/README.md` e `requirements.txt` (sem script de teste definido atualmente)         |

> **Atenção ao lint:** os scripts `lint` de `backend/`, `bff-mobile/` e `frontend/` usam ESLint com `--fix` e podem modificar arquivos. Inspecione o script e o diff antes de executá-los; prefira uma execução sem autofix para checagem somente leitura.

## Guias de domínio e skills (sob demanda)

Os documentos em `.github/instructions/` são referências técnicas por domínio — carregue apenas o guia relevante para a área alterada. Eles podem ficar defasados; trate código, testes e configuração atuais como fonte de verdade e atualize a documentação quando uma mudança alterar um contrato estabelecido.

- **Arquitetura e infraestrutura:** [backend](.github/instructions/backend-architecture.md) · [frontend](.github/instructions/frontend-patterns.md) · [mobile](.github/instructions/mobile-architecture.md) · [banco de dados](.github/instructions/database-schema.md) · [testes e qualidade](.github/instructions/testing-quality.md) · [desenvolvimento e deploy](.github/instructions/deployment-commands.md)
- **Guias de módulos backend:** [payables](.github/instructions/module-guides/payables-guide.md) · [payments](.github/instructions/module-guides/payments-guide.md) · [receivables](.github/instructions/module-guides/receivables-guide.md) · [reports](.github/instructions/module-guides/reports-guide.md) · [auth](.github/instructions/module-guides/auth-guide.md) · [users](.github/instructions/module-guides/users-guide.md) · [organizations](.github/instructions/module-guides/organizations-guide.md) · [dashboard](.github/instructions/module-guides/dashboard-guide.md) · [categories](.github/instructions/module-guides/categories-guide.md) · [tags](.github/instructions/module-guides/tags-guide.md) · [vendors](.github/instructions/module-guides/vendors-guide.md) · [customers](.github/instructions/module-guides/customers-guide.md) · [admin](.github/instructions/module-guides/admin-guide.md) · [health](.github/instructions/module-guides/health-guide.md) · [batch-import](.github/instructions/module-guides/batch-import-guide.md)
- **Skills do repositório:** `.agents/skills/` (fluxos de OpenSpec, inspeção de banco local, SonarQube e UI) e `.github/skills/` (`mobile-create-screen/`, `mobile-create-feature/`, `mobile-create-component/` — consultar ao criar telas, features ou componentes compartilhados no mobile).
