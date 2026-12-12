---
trigger: glob
globs: "backend/src/**"
description: "Regras arquiteturais para módulos NestJS em backend/src (camada centralizada de repositories, transações opacas e convivência entre módulos refatorados e CRUD simples)."
---

# Arquitetura de Módulos Backend

- Antes de implementar ou alterar um módulo em `backend/src/modules/`, inspecione o próprio módulo e módulos vizinhos para seguir o padrão adotado ali.
- **Camada de persistência centralizada:** toda leitura e escrita de entidades de domínio deve passar pelos entity repositories em `backend/src/infrastructure/database/repositories/` (registrados e exportados pelo `DatabaseModule` global).
- **Isolamento do ORM (Prisma):** `PrismaService`, `new PrismaClient()`, `Prisma.TransactionClient`, chamadas `tx.<model>.*` e construção de cláusulas `Prisma.*WhereInput`/`Include`/`CreateInput` são proibidos em services, use-cases e domínio dos módulos de negócio.
- **Transações atômicas:** use `TransactionManager.run(async tx => ...)` e propague o tipo opaco `TransactionContext` (de `backend/src/infrastructure/database/`) aos repositories participantes.
- **Fronteira de read-repositories analíticos:** apenas `backend/src/infrastructure/database/` e os read-repositories analíticos em `backend/src/modules/dashboard/repositories/` e `backend/src/modules/reports/repositories/` podem injetar `PrismaService` diretamente (para agregações multi-tabela e SQL bruto de relatórios).
- **Convivência entre estilos de módulo:** `payables`, `payments`, `receivables` e `reports` usam camadas separadas (`domain/`, `use-cases/`, `services/`); módulos CRUD simples (`customers`, `vendors`, `categories`, `tags`, `users`, `organizations`, `notifications`, `system-settings`, `auth`) mantêm services enxutas sobre os repositories centralizados (e `BaseEntityService` sobre `BaseTenantRepository`). **Não faça migrações arquiteturais incidentais** fora do escopo solicitado.
- Para detalhes estruturais e padrões específicos do módulo alterado, consulte [backend-architecture.md](../../.github/instructions/backend-architecture.md) e os guias em `.github/instructions/module-guides/`, tratando o código e os testes atuais como fonte de verdade.
