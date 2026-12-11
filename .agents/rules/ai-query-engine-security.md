---
trigger: glob
globs: "ai-query-engine/**"
description: "Regras de segurança e isolamento por organização para consultas SQL no serviço ai-query-engine."
---

# Segurança do AI Query Engine

- Em consultas SQL geradas ou executadas pelo `ai-query-engine`, preserve integralmente as validações de segurança, listas de permissão/restrições de leitura e guardas existentes.
- Garanta isolamento estrito por organização (`organization_id`) em toda consulta executada; nunca permita vazamento de dados entre tenants.
- Nunca execute SQL arbitrário nem remova, enfraqueça ou contorne guardas de segurança para fazer um teste passar.
