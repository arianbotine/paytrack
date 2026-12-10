# AGENTS.md

## Escopo e contexto

Estas instruções valem para todo o repositório. Leia o guia especializado da área alterada antes de editar; os documentos em `.github/instructions/` são referências por domínio, não regras que precisam ser carregadas para toda tarefa. Instruções mais próximas do arquivo e pedidos explícitos do usuário prevalecem quando aplicáveis.

PayTrack é um monorepo financeiro multi-tenant:

- `backend/`: API NestJS e Prisma.
- `bff-mobile/`: BFF NestJS consumido pelo aplicativo.
- `frontend/`: aplicação web React + Vite.
- `mobile/`: aplicativo Expo/React Native.
- `ai-query-engine/`: serviço Python/FastAPI para consultas em linguagem natural.
- `backend/prisma/`: schema e migrações PostgreSQL.

Use Node.js 22+ e npm 11+ para os pacotes JavaScript. Consulte os arquivos `package.json`, `README.md` e configurações locais como fonte de verdade para scripts, versões e estrutura: este monorepo tem stacks e convenções diferentes por pacote.

## Regras de implementação

- Preserve o escopo da tarefa e alterações preexistentes; não reverta nem reformate mudanças alheias.
- Antes de introduzir uma abstração ou dependência, procure um padrão ou utilitário já usado no pacote.
- Inspecione o módulo vizinho antes de escolher uma arquitetura. Payables, payments, receivables e reports usam uma arquitetura refatorada; outros módulos ainda podem seguir o padrão legado. Não faça migrações arquiteturais incidentais.
- Em endpoints e consultas tenant-scoped, derive a organização do contexto autenticado e aplique `organizationId` em toda leitura, escrita e agregação. Não confie em identificadores de organização fornecidos livremente pelo cliente.
- Para alterações de banco, confira `backend/prisma/schema.prisma`, relações, índices e migrações existentes. Gere uma migração apropriada; não use `db push` como substituto de migração versionada.
- Preserve os contratos financeiros: valores persistidos como `Decimal(15,2)`, conversões explícitas nos limites da aplicação e datas da API em UTC/ISO. Verifique arredondamento e fuso horário em cálculos.
- Mensagens de erro e texto apresentado ao usuário devem seguir o português e os padrões existentes no pacote.
- Para consultas SQL geradas ou executadas pelo AI Query Engine, preserve as validações de segurança e o isolamento por organização; nunca execute SQL arbitrário nem remova guardas para fazer um teste passar.
- Não registre nem inclua em código, testes ou documentação tokens, senhas reais, dados pessoais ou segredos. Credenciais de seed são exclusivamente locais e não devem ser tratadas como valores de produção.

## Validação

Execute primeiro a checagem mais específica para os arquivos alterados. Comandos úteis:

| Área            | Comandos                                                                                                         |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Backend         | `cd backend && npm run build`; testes: `npm test -- --runInBand`; E2E: `npm run test:e2e`                        |
| BFF             | `cd bff-mobile && npm run build`                                                                                 |
| Frontend        | `cd frontend && npm run build`                                                                                   |
| Mobile          | `cd mobile && npm run ts:check`; lint: `npm run lint`                                                            |
| AI Query Engine | Consulte `ai-query-engine/README.md` e `requirements.txt`; não há script de teste definido no pacote atualmente. |

Os scripts `lint` de backend, BFF e frontend usam ESLint com `--fix` e podem alterar arquivos. Inspecione o script e o diff antes de executá-los; prefira uma invocação sem autofix para uma checagem somente leitura. Não afirme que testes passaram se não foram executados. Não amplie a suíte sem necessidade depois de passar a validação relevante.

## Operações com efeitos colaterais

- `make up` chama `make db-sync`, que executa `prisma db push --accept-data-loss`. Não o use sem confirmar que o banco é descartável ou sem proteger os dados locais.
- `make migrate` depende de `make reset`, que remove volumes do Docker Compose (`down -v`) antes de aplicar migrações. É destrutivo; não execute como validação rotineira.
- `make reset`, `make clean`, `make setup-force` e comandos de deploy/atualização podem apagar dados, dependências ou alterar ambientes. Inspecione o alvo antes de executá-lo e obtenha autorização quando houver risco a dados não descartáveis.
- Prefira builds, testes unitários e verificações de tipos que não alterem banco, arquivos de dependência ou dados do usuário.

## Guias por domínio

- Arquitetura backend: [.github/instructions/backend-architecture.md](.github/instructions/backend-architecture.md)
- Padrões frontend: [.github/instructions/frontend-patterns.md](.github/instructions/frontend-patterns.md)
- Arquitetura mobile: [.github/instructions/mobile-architecture.md](.github/instructions/mobile-architecture.md)
- Banco de dados: [.github/instructions/database-schema.md](.github/instructions/database-schema.md)
- Testes e qualidade: [.github/instructions/testing-quality.md](.github/instructions/testing-quality.md)
- Desenvolvimento e deploy: [.github/instructions/deployment-commands.md](.github/instructions/deployment-commands.md)
- Módulos backend: [payables](.github/instructions/module-guides/payables-guide.md), [payments](.github/instructions/module-guides/payments-guide.md), [receivables](.github/instructions/module-guides/receivables-guide.md), [reports](.github/instructions/module-guides/reports-guide.md), [auth](.github/instructions/module-guides/auth-guide.md), [users](.github/instructions/module-guides/users-guide.md), [organizations](.github/instructions/module-guides/organizations-guide.md), [dashboard](.github/instructions/module-guides/dashboard-guide.md), [categories](.github/instructions/module-guides/categories-guide.md), [tags](.github/instructions/module-guides/tags-guide.md), [vendors](.github/instructions/module-guides/vendors-guide.md), [customers](.github/instructions/module-guides/customers-guide.md), [admin](.github/instructions/module-guides/admin-guide.md), [health](.github/instructions/module-guides/health-guide.md).
- Importação em lote: [.github/instructions/module-guides/batch-import-guide.md](.github/instructions/module-guides/batch-import-guide.md)
- Skills mobile: `.github/skills/mobile-create-screen/`, `.github/skills/mobile-create-feature/` e `.github/skills/mobile-create-component/` (consultar a skill correspondente ao criar uma tela, feature ou componente compartilhado).

Os guias de módulo variam em detalhe e podem ficar desatualizados. Trate o código, os testes e os arquivos de configuração atuais como fonte de verdade; corrija a documentação relevante quando uma alteração mudar um contrato ou padrão estabelecido.
