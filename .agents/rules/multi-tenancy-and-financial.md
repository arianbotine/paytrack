---
trigger: model_decision
description: "Aplicar ao criar ou alterar endpoints, consultas, serviços, DTOs ou cálculos que envolvam isolamento multi-tenant (organizationId), valores monetários ou datas financeiras."
---

# Multi-Tenancy e Contratos Financeiros

## Isolamento multi-tenant

- Em endpoints, casos de uso e consultas tenant-scoped, derive sempre a organização a partir do contexto autenticado (`organizationId`).
- Aplique `organizationId` explicitamente em toda leitura, escrita, atualização, exclusão e agregação.
- Nunca confie em identificadores de organização enviados livremente pelo cliente (body, query ou params) para autorizar ou filtrar dados.

## Contratos financeiros

- Valores monetários são persistidos como `Decimal(15,2)` no banco de dados.
- Faça conversões explícitas nos limites da aplicação (banco ↔ domínio ↔ DTO/API ↔ UI) e valide arredondamento em cálculos, rateios e parcelas para evitar divergência de centavos.
- Datas trafegadas pela API devem seguir o padrão UTC/ISO; verifique efeitos de fuso horário em vencimentos, baixas, filtros de período e relatórios.
