---
trigger: model_decision
description: "Aplicar ao planejar, criar ou revisar alterações no schema Prisma, modelos, relações, índices ou migrações de banco de dados."
---

# Schema e Migrações de Banco de Dados

- Antes de alterar o banco, confira `backend/prisma/schema.prisma`, relações, chaves estrangeiras, índices e migrações já aplicadas em `backend/prisma/migrations/`.
- Toda alteração estrutural deve gerar uma migração versionada apropriada; **nunca use `prisma db push` como substituto de migração versionada**.
- Preserve o mapeamento de tabelas e colunas em `snake_case`, tipos monetários `Decimal(15,2)` e integridade do isolamento por `organization_id`.
- Para detalhes de modelos e convenções do banco, consulte `.github/instructions/database-schema.md` e confirme sempre contra `backend/prisma/schema.prisma`.
