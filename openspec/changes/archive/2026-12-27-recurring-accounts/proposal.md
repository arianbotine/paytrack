# Proposal

## Why

Hoje o PayTrack permite criar apenas contas avulsas (`1x`) ou parceladas (`Nx`), obrigando gestores financeiros e contadores a relançar despesas e receitas periódicas manualmente (aluguel, internet, mensalidades, honorários) ou a distorcer o parcelamento para simular recorrência. Introduzir contas recorrentes de parcela única com visualização agrupada, cancelamento irreversível e geração interna compatível com o Render Free Tier elimina esse atrito diário sem poluir as listagens nem exigir infraestrutura de cron externo.

## What Changes

- **Criação de Contas Recorrentes (Pagar e Receber):**
  - Novo fluxo no formulário web (`AccountFormDialog`) alternando entre `Única / Parcelada` e `Recorrente`.
  - No fluxo recorrente, cada conta gerada é sempre de **parcela única (`1x`)** e **não permite registrar pagamento/recebimento imediato** na criação.
  - Configuração de espaçamento de geração com padrões de mercado (`Semanal`, `Quinzenal`, `Mensal` como padrão, `Bimestral`, `Trimestral`, `Semestral` e `Anual`) e opções de término (`Sem data de término / contínua`, `Até o final do ano`, `Até um mês/ano específico` e `Após N ocorrências`).
- **Processamento 100% Interno Compatível com Render Free Tier:**
  - Recorrências com término definido são materializadas integralmente na criação.
  - Recorrências contínuas (`sem data de término`) geram uma **janela móvel inicial de 6 meses** na criação e avançam automaticamente via **Lazy Catch-up idempotente** (extensível até 12 meses quando o usuário filtra períodos futuros) ao consultar listagens, dashboard, relatórios e alertas de vencimento — sem depender de cron/worker externo.
- **Visualização Agrupada e Moderna na Aplicação Web:**
  - Contas geradas por uma mesma recorrência passam a ser apresentadas de forma **agrupada e expansível** na `AccountsTable` (desktop) e nos cards mobile, evitando poluição visual com dezenas de linhas idênticas e destacando badge de recorrência (`Ativa` / `Cancelada`), valor unitário, próximo vencimento e progresso.
- **Cancelamento Irreversível e Exclusão (Geral e Individual):**
  - Ação de **cancelar recorrência** protegida por diálogo de confirmação explícito alertando que a ação é permanente e não pode ser reativada (exigindo nova conta recorrente). Ao confirmar, marca a série como `CANCELLED` e remove automaticamente as contas futuras ainda `PENDING`, preservando contas pagas, parciais e já vencidas no histórico.
  - **Exclusão individual** mantida para cada conta gerada da série, conforme comportamento atual.
  - **Exclusão geral da série** permitida quando nenhuma ocorrência da série possui pagamento/alocação; caso existam baixas vinculadas, a exclusão geral é bloqueada com orientação clara para cancelar a recorrência ou estornar os pagamentos primeiro.
- **Feedback Visual Contínuo:**
  - Todos os fluxos assíncronos internos (criação, sincronização automática de janela móvel, cancelamento e exclusões) exibem estado claro de carregamento e confirmação explícita ao finalizar.

## Capabilities

### New Capabilities

- `recurring-accounts`: Regras de domínio, modelagem, materialização interna sob demanda (janela móvel + lazy catch-up idempotente), listagem agrupada, cancelamento irreversível com limpeza de pendentes futuras, exclusão geral/individual e feedback visual de contas recorrentes para Contas a Pagar e Contas a Receber.

### Modified Capabilities

- `accounts-web-creation-ux`: Inclusão da alternância `Única / Parcelada` vs `Recorrente` no formulário web de criação, desabilitando parcelamento e ocultando baixa imediata no modo recorrente, com presets de espaçamento/término e prévia compacta das ocorrências.
- `accounts-operational-summary-and-query`: Extensão das consultas `GET /payables` e `GET /receivables` para acionar materialização interna sob demanda por organização, retornar metadados de série recorrente para agrupamento visual e informar `recurrenceSync` quando novas contas forem geradas automaticamente, mantendo precisão do `summary` agregado.

## Impact

- **Banco de dados (`backend/prisma/`):** Nova migração versionada criando tabela(s) de série recorrente (`organization_id`, frequência, regra de término, status `ACTIVE`/`CANCELLED`, ponteiros de janela móvel) e vínculo opcional em `payables` e `receivables` com constraint única de idempotência por ocorrência.
- **Backend (`backend/src/modules/`):** Novo módulo/serviços de recorrência integrados a `payables`, `receivables`, `dashboard`, `reports` e `notifications` (sem migrações arquiteturais incidentais), mantendo isolamento multi-tenant (`organizationId`) e precisão `Decimal(15,2)` / UTC-ISO.
- **Frontend (`frontend/src/shared/` e `frontend/src/features/payables|receivables/`):** Evolução de `AccountFormDialog`, `AccountsTable`, cards mobile, `AccountSummaryBar` e hooks de consulta/mutação com feedback explícito de carregamento e conclusão.
- **Não-objetivos (fora de escopo nesta mudança):**
  - Workflows ou crons externos (GitHub Actions, Render Cron Jobs, Redis/BullMQ).
  - Edição retroativa em lote das regras de uma série já criada (edições continuam sendo feitas individualmente por ocorrência gerada).
  - Suporte nativo à criação/gestão de recorrências no app `mobile/` (o app móvel continua exibindo normalmente as contas geradas de parcela única já persistidas).
