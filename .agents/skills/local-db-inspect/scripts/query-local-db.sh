#!/usr/bin/env bash
set -euo pipefail

# Executa consultas SOMENTE LEITURA no PostgreSQL local do PayTrack.
# Prioriza o container Docker (serviço `db` / `paytrack-db`) e usa `psql` local
# apenas como fallback estritamente para hosts locais (localhost/127.0.0.1/::1).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../../.." && pwd)"
COMPOSE_FILE="$REPO_ROOT/docker-compose.yml"
PGOPTIONS_RO="-c default_transaction_read_only=on -c statement_timeout=15000"

usage() {
  cat <<'EOF'
Uso: query-local-db.sh [opções] ["SQL"]

Executa consultas e introspecção em modo SOMENTE LEITURA no banco local do PayTrack.

Opções:
  --status                Verifica conectividade, banco/usuário ativo e versão do PostgreSQL
  --tables                Lista tabelas do schema public com estimativa de linhas e tamanho
  --describe <tabela>     Mostra estrutura, colunas, tipos, índices e constraints da tabela
  --relations [tabela]    Lista chaves estrangeiras (todas ou ligadas a uma tabela específica)
  --enums                 Lista todos os enums e valores ativos no schema public
  --migrations            Lista as últimas migrações registradas em _prisma_migrations
  --format <tipo>         Formato de saída: table (padrão), expanded, csv
  -f <arquivo.sql>        Executa o conteúdo de um arquivo SQL (enviado via stdin)
  -h, --help              Exibe esta ajuda

Exemplos:
  query-local-db.sh --status
  query-local-db.sh --tables
  query-local-db.sh --enums
  query-local-db.sh --relations
  query-local-db.sh --describe <tabela>
  query-local-db.sh --relations <tabela>
  query-local-db.sh "SELECT current_database(), now();"
  query-local-db.sh --format expanded "SELECT * FROM _prisma_migrations ORDER BY started_at DESC LIMIT 3;"
  echo "SELECT current_database();" | query-local-db.sh
EOF
}

read_env_var() {
  local env_file="$1"
  local key="$2"
  [[ -f "$env_file" ]] || return 1

  local line
  line="$(grep -E "^[[:space:]]*(export[[:space:]]+)?${key}=" "$env_file" | tail -n 1 || true)"
  [[ -n "$line" ]] || return 1

  local value="${line#*=}"
  value="${value%$'\r'}"
  value="${value#\"}"
  value="${value%\"}"
  value="${value#\'}"
  value="${value%\'}"
  printf '%s' "$value"
}

strip_prisma_schema_param() {
  local url="$1"
  # Remove o parâmetro `schema=...` usado pelo Prisma (rejeitado pelo psql nativo).
  url="$(printf '%s' "$url" | sed -E 's/([?&])schema=[^&]*&/\1/g; s/[?&]schema=[^&]*$//g')"
  printf '%s' "$url"
}

extract_host_from_url() {
  local url="$1"
  local without_scheme="${url#*://}"
  local authority="${without_scheme%%/*}"
  authority="${authority%%\?*}"
  local hostport="${authority##*@}"
  if [[ "$hostport" == \[* ]]; then
    local ipv6="${hostport#\[}"
    printf '%s' "${ipv6%%\]*}"
    return 0
  fi
  printf '%s' "${hostport%%:*}"
}

is_local_database_url() {
  local url="$1"
  local host
  host="$(extract_host_from_url "$url")"
  case "$host" in
    ""|"localhost"|"127.0.0.1"|"::1")
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

validate_identifier() {
  local name="$1"
  if [[ ! "$name" =~ ^[a-zA-Z0-9_]+$ ]]; then
    echo "Erro: identificador SQL inválido '$name'." >&2
    exit 1
  fi
}

detect_transport() {
  if command -v docker >/dev/null 2>&1; then
    if [[ -f "$COMPOSE_FILE" ]] && docker compose -f "$COMPOSE_FILE" ps --status running --services 2>/dev/null | grep -qx "db"; then
      TRANSPORT="docker-compose"
      return 0
    fi
    if [[ -n "$(docker ps --filter "name=^/paytrack-db$" --filter "status=running" -q 2>/dev/null || true)" ]]; then
      TRANSPORT="docker-exec"
      return 0
    fi
  fi

  if command -v psql >/dev/null 2>&1; then
    local candidate_url="${DATABASE_URL:-}"
    if [[ -z "$candidate_url" ]]; then
      candidate_url="$(read_env_var "$REPO_ROOT/backend/.env" "DATABASE_URL" || true)"
    fi
    if [[ -z "$candidate_url" ]]; then
      candidate_url="$(read_env_var "$REPO_ROOT/.env" "DATABASE_URL" || true)"
    fi

    if [[ -n "$candidate_url" ]]; then
      if ! is_local_database_url "$candidate_url"; then
        echo "Erro: DATABASE_URL aponta para um host não-local. Esta skill só permite inspecionar o banco local." >&2
        exit 2
      fi
      LOCAL_DATABASE_URL="$(strip_prisma_schema_param "$candidate_url")"
      TRANSPORT="host-psql"
      return 0
    fi
  fi

  cat >&2 <<'EOF'
Erro: banco PostgreSQL local não está acessível.
- Container Docker 'paytrack-db' (serviço 'db' em docker-compose.yml) não está em execução.
- Nenhum cliente `psql` local com DATABASE_URL apontando para localhost foi encontrado.

Para iniciar APENAS o container do banco com segurança:
  make db-up
  # ou
  docker compose up -d db

Atenção: NÃO execute `make up` (dispara `prisma db push --accept-data-loss`),
nem `make reset` / `make migrate` (removem volumes Docker).
EOF
  exit 1
}

run_psql() {
  local -a extra_args=("$@")
  local env_db_user env_db_name
  env_db_user="$(read_env_var "$REPO_ROOT/.env" "DB_USER" || true)"
  env_db_name="$(read_env_var "$REPO_ROOT/.env" "DB_NAME" || true)"
  local db_user="${DB_USER:-${env_db_user:-paytrack}}"
  local db_name="${DB_NAME:-${env_db_name:-paytrack}}"

  case "$TRANSPORT" in
    docker-compose)
      docker compose -f "$COMPOSE_FILE" exec -T \
        -e "PGOPTIONS=$PGOPTIONS_RO" \
        db psql -U "$db_user" -d "$db_name" -v ON_ERROR_STOP=1 --no-psqlrc \
        ${FORMAT_ARGS[@]+"${FORMAT_ARGS[@]}"} "${extra_args[@]}"
      ;;
    docker-exec)
      docker exec -i \
        -e "PGOPTIONS=$PGOPTIONS_RO" \
        paytrack-db psql -U "$db_user" -d "$db_name" -v ON_ERROR_STOP=1 --no-psqlrc \
        ${FORMAT_ARGS[@]+"${FORMAT_ARGS[@]}"} "${extra_args[@]}"
      ;;
    host-psql)
      PGOPTIONS="$PGOPTIONS_RO" \
        psql "$LOCAL_DATABASE_URL" -v ON_ERROR_STOP=1 --no-psqlrc \
        ${FORMAT_ARGS[@]+"${FORMAT_ARGS[@]}"} "${extra_args[@]}"
      ;;
    *)
      echo "Erro interno: transporte desconhecido '$TRANSPORT'." >&2
      exit 1
      ;;
  esac
}

ACTION=""
FORMAT="table"
SQL_FILE=""
DESCRIBE_TABLE=""
RELATIONS_TABLE=""
INLINE_SQL=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --status)
      ACTION="status"
      shift
      ;;
    --tables)
      ACTION="tables"
      shift
      ;;
    --describe)
      [[ $# -ge 2 ]] || { echo "Erro: --describe requer o nome da tabela." >&2; exit 1; }
      ACTION="describe"
      DESCRIBE_TABLE="$2"
      shift 2
      ;;
    --relations)
      ACTION="relations"
      if [[ $# -ge 2 && "$2" != -* ]]; then
        RELATIONS_TABLE="$2"
        shift 2
      else
        shift
      fi
      ;;
    --enums)
      ACTION="enums"
      shift
      ;;
    --migrations)
      ACTION="migrations"
      shift
      ;;
    --format)
      [[ $# -ge 2 ]] || { echo "Erro: --format requer um valor (table, expanded, csv)." >&2; exit 1; }
      FORMAT="$2"
      shift 2
      ;;
    -f)
      [[ $# -ge 2 ]] || { echo "Erro: -f requer o caminho de um arquivo SQL." >&2; exit 1; }
      SQL_FILE="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    --)
      shift
      if [[ $# -gt 0 ]]; then
        INLINE_SQL="$*"
      fi
      break
      ;;
    -*)
      echo "Erro: opção desconhecida '$1'. Use --help para ver as opções." >&2
      exit 1
      ;;
    *)
      if [[ -n "$INLINE_SQL" ]]; then
        INLINE_SQL="$INLINE_SQL $1"
      else
        INLINE_SQL="$1"
      fi
      shift
      ;;
  esac
done

FORMAT_ARGS=()
case "$FORMAT" in
  table)
    ;;
  expanded)
    FORMAT_ARGS+=(-x)
    ;;
  csv)
    FORMAT_ARGS+=(--csv)
    ;;
  *)
    echo "Erro: formato inválido '$FORMAT'. Use: table, expanded ou csv." >&2
    exit 1
    ;;
esac

if [[ "$ACTION" == "describe" ]]; then
  validate_identifier "$DESCRIBE_TABLE"
elif [[ "$ACTION" == "relations" && -n "$RELATIONS_TABLE" ]]; then
  validate_identifier "$RELATIONS_TABLE"
fi

TRANSPORT=""
LOCAL_DATABASE_URL=""
detect_transport

case "$ACTION" in
  status)
    echo "Transporte ativo: $TRANSPORT (modo somente leitura + timeout 15s)"
    run_psql -c "SELECT current_database() AS database, current_user AS db_user, current_setting('default_transaction_read_only') AS read_only, version();"
    exit 0
    ;;
  tables)
    run_psql -c "
      SELECT
        c.relname AS table_name,
        COALESCE(s.n_live_tup, 0) AS estimated_rows,
        pg_size_pretty(pg_total_relation_size(c.oid)) AS total_size
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
      ORDER BY c.relname;
    "
    exit 0
    ;;
  describe)
    run_psql -c "\\d+ public.${DESCRIBE_TABLE}"
    exit 0
    ;;
  relations)
    table_filter=""
    if [[ -n "$RELATIONS_TABLE" ]]; then
      table_filter="AND (src.relname = '${RELATIONS_TABLE}' OR dst.relname = '${RELATIONS_TABLE}')"
    fi
    run_psql -c "
      SELECT
        src.relname AS source_table,
        string_agg(src_col.attname, ', ' ORDER BY u.ord) AS source_columns,
        dst.relname AS target_table,
        string_agg(dst_col.attname, ', ' ORDER BY u.ord) AS target_columns,
        con.conname AS constraint_name
      FROM pg_constraint con
      JOIN pg_class src ON src.oid = con.conrelid
      JOIN pg_namespace src_ns ON src_ns.oid = src.relnamespace
      JOIN pg_class dst ON dst.oid = con.confrelid
      JOIN LATERAL unnest(con.conkey, con.confkey) WITH ORDINALITY AS u(src_attnum, dst_attnum, ord) ON true
      JOIN pg_attribute src_col ON src_col.attrelid = con.conrelid AND src_col.attnum = u.src_attnum
      JOIN pg_attribute dst_col ON dst_col.attrelid = con.confrelid AND dst_col.attnum = u.dst_attnum
      WHERE con.contype = 'f'
        AND src_ns.nspname = 'public'
        ${table_filter}
      GROUP BY src.relname, dst.relname, con.conname
      ORDER BY src.relname, con.conname;
    "
    exit 0
    ;;
  enums)
    run_psql -c "
      SELECT
        t.typname AS enum_name,
        string_agg(e.enumlabel, ', ' ORDER BY e.enumsortorder) AS values
      FROM pg_type t
      JOIN pg_enum e ON e.enumtypid = t.oid
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public'
      GROUP BY t.typname
      ORDER BY t.typname;
    "
    exit 0
    ;;
  migrations)
    run_psql -c "
      SELECT
        migration_name,
        started_at,
        finished_at,
        applied_steps_count,
        rolled_back_at
      FROM _prisma_migrations
      ORDER BY started_at DESC
      LIMIT 20;
    "
    exit 0
    ;;
esac

if [[ -n "$SQL_FILE" ]]; then
  if [[ ! -f "$SQL_FILE" ]]; then
    echo "Erro: arquivo SQL não encontrado: $SQL_FILE" >&2
    exit 1
  fi
  run_psql < "$SQL_FILE"
elif [[ -n "$INLINE_SQL" ]]; then
  run_psql -c "$INLINE_SQL"
elif [[ ! -t 0 ]]; then
  run_psql
else
  usage >&2
  exit 1
fi
