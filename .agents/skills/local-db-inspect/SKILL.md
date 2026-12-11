---
name: local-db-inspect
description: >-
  Guia e utilitário somente leitura para inspecionar o banco de dados PostgreSQL
  local do PayTrack via Docker Compose ou psql local, sem depender de MCP ou
  caminhos específicos de máquina. Use quando precisar analisar dados reais do
  ambiente local para tomar uma decisão de implementação, entender contexto de
  domínio, investigar inconsistências ou bugs financeiros, validar hipóteses de
  regras de negócio, conferir migrações aplicadas ou verificar estrutura, índices
  e distribuição de registros nas tabelas locais.
---

# Inspeção Somente Leitura do Banco de Dados Local (PayTrack)

Esta skill padroniza o acesso **seguro, portável, somente leitura e orientado à introspecção dinâmica** ao PostgreSQL local do PayTrack (`docker-compose.yml` ou instância local em `localhost`) para apoiar decisões de implementação, investigação de bugs e entendimento do contexto real de dados.

> **Sem cópia estática de schema:** esta skill não duplica listas manuais de tabelas, colunas ou enums. A descoberta do modelo deve ser feita sempre diretamente no **catálogo vivo do PostgreSQL** e em `backend/prisma/schema.prisma`, evitando defasagem conforme a aplicação evolui.

## Guardrails Obrigatórios

- **Somente leitura no nível do PostgreSQL:** execute sempre via [scripts/query-local-db.sh](./scripts/query-local-db.sh), que injeta `PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=15000"`. Nunca execute `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `ALTER` ou `DROP` durante inspeções.
- **Estritamente banco local:** nunca consulte bancos remotos/produção (ex.: Neon, RDS, Supabase). O script recusa automaticamente qualquer `DATABASE_URL` fora de `localhost`, `127.0.0.1` ou `::1`.
- **Nunca rode alvos destrutivos do `Makefile`:**
  - **Não execute `make up`** (chama `make db-sync`, que roda `prisma db push --accept-data-loss`).
  - **Não execute `make reset` nem `make migrate`** (removem volumes Docker com `down -v`).
  - Se o banco local não estiver ativo e for necessário iniciá-lo, use apenas `make db-up` ou `docker compose up -d db` (após confirmar que faz sentido iniciar o container no contexto da tarefa).
- **Segredos e privacidade:**
  - **Nunca** leia ou imprima arquivos `.env`, `DATABASE_URL` ou senhas no terminal/resposta.
  - **Nunca** selecione colunas de credenciais, segredos ou tokens (qualquer coluna como `password`, `*_hash`, `token`, `*_token`, `secret`, `value` em tabelas de autenticação/sessão/verificação).
  - Evite `SELECT *` em tabelas com PII ou payloads JSON grandes; projete apenas as colunas necessárias e mascare dados pessoais (`email`, `document`, `phone`, endereços) ao reportar achados.
- **Isolamento multi-tenant:** o PayTrack é multi-tenant; em tabelas com chave de organização (`organization_id` ou equivalente no schema atual), filtre ou agrupe por organização para não misturar métricas entre tenants.

---

## Fluxo de Trabalho

### Etapa 1 — Verificar conectividade do banco local

Execute a partir da raiz do repositório:

```bash
.agents/skills/local-db-inspect/scripts/query-local-db.sh --status
```

O script resolve automaticamente o transporte, sem caminhos fixos de máquina:
1. **`docker-compose`** (preferencial): usa o serviço `db` de `docker-compose.yml` (sem exigir `psql` instalado no host).
2. **`docker-exec`**: fallback se o container `paytrack-db` já estiver em execução.
3. **`host-psql`**: fallback se houver `psql` no host e `DATABASE_URL` apontar estritamente para `localhost`/`127.0.0.1`/`::1` (removendo automaticamente `?schema=...`, incompatível com `psql`).

Se o banco estiver parado, informe o usuário ou inicie apenas o serviço do banco com `docker compose up -d db` (ou `make db-up`).

### Etapa 2 — Descobrir o schema real dinamicamente (antes de escrever SQL)

**Nunca assuma nomes de tabelas, colunas ou valores de enum de memória.** Sempre descubra a estrutura atual usando o catálogo do banco vivo e/ou `backend/prisma/schema.prisma`:

```bash
# 1. Listar tabelas reais do schema public, estimativa de linhas e tamanho
.agents/skills/local-db-inspect/scripts/query-local-db.sh --tables

# 2. Listar enums e valores reais ativos no banco
.agents/skills/local-db-inspect/scripts/query-local-db.sh --enums

# 3. Listar chaves estrangeiras reais (todas ou apenas ligadas a uma tabela)
.agents/skills/local-db-inspect/scripts/query-local-db.sh --relations
.agents/skills/local-db-inspect/scripts/query-local-db.sh --relations <nome_da_tabela>

# 4. Inspecionar colunas, tipos, defaults, índices e constraints de uma tabela
.agents/skills/local-db-inspect/scripts/query-local-db.sh --describe <nome_da_tabela>

# 5. Conferir se o banco local está alinhado com as migrações do Prisma
.agents/skills/local-db-inspect/scripts/query-local-db.sh --migrations
```

Se houver divergência entre `backend/prisma/schema.prisma` e o banco local (ex.: migrações pendentes ou `db push` antigo), sinalize isso explicitamente antes de tirar conclusões sobre os dados.

### Etapa 3 — Executar consultas diagnósticas somente leitura

Com os nomes exatos confirmados na Etapa 2:
- Use sempre `LIMIT` em consultas exploratórias (ex.: `LIMIT 20` ou `LIMIT 50`).
- Projete colunas explícitas em vez de `SELECT *`.
- Respeite tipos numéricos (`Decimal`) e datas em UTC ao fazer agregações ou comparações temporais.
- Use `--format expanded` para registros com muitas colunas ou `--format csv` para saída compacta.

Formas de invocação:

```bash
# Consulta inline
.agents/skills/local-db-inspect/scripts/query-local-db.sh "SELECT ..."

# Saída expandida (-x)
.agents/skills/local-db-inspect/scripts/query-local-db.sh --format expanded "SELECT ..."

# Consulta multi-linha via stdin (heredoc)
.agents/skills/local-db-inspect/scripts/query-local-db.sh <<'SQL'
SELECT ...
LIMIT 20;
SQL

# Consulta a partir de arquivo SQL temporário (transmitido via stdin)
.agents/skills/local-db-inspect/scripts/query-local-db.sh -f caminho/consulta.sql
```

### Etapa 4 — Traduzir achados para a decisão técnica

Ao responder ao usuário ou usar os achados na implementação:
- Resuma apenas o padrão estrutural, contagens, casos de borda ou divergências encontradas.
- Não despeje tabelas extensas nem PII bruto na resposta.
- Trate os dados locais como evidência complementar ao código, `backend/prisma/schema.prisma` e `backend/prisma/migrations/` — nunca assuma que o dataset local representa 100% da produção.

---

## Fallback Manual (sem o script helper)

Caso precise rodar diretamente via Docker em um ambiente sem bash compatível, mantenha obrigatoriamente `default_transaction_read_only=on` e `statement_timeout`:

```bash
docker compose exec -T \
  -e PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=15000" \
  db psql -U "${DB_USER:-paytrack}" -d "${DB_NAME:-paytrack}" \
  -v ON_ERROR_STOP=1 --no-psqlrc \
  -c "\dt"
```
