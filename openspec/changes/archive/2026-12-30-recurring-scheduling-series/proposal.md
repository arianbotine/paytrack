# Proposal: Séries Recorrentes de Agendamentos e Cobrança Desacoplada

## Why

O módulo de Agenda atual do PayTrack atende muito bem negócios orientados a atendimentos avulsos (como clínicas médicas e odontológicas), pois opera sobre agendamentos individuais com vínculo financeiro 1:1 (`Appointment` <-> `Receivable`). Entretanto, prestadores de serviço e clínicas que trabalham com frequência semanal ou pacotes seriados (como psicólogos, fisioterapeutas, pilates e fonoaudiólogos — por exemplo, 3 sessões por semana com pagamento toda sexta-feira ou pacote fechado de 12 sessões) precisam hoje cadastrar cada horário manualmente e não conseguem vincular várias sessões a uma cobrança periódica ou única.

Introduzir séries recorrentes na Agenda com cobrança desacoplada torna o sistema versátil para ambos os modelos de negócio na mesma organização, sem adicionar fricção ao fluxo rápido de agendamento avulso.

## What Changes

- **Criação de séries recorrentes na Agenda (`AppointmentSeries`):**
  - Mantém `Atendimento único` como padrão imediato no formulário `Novo agendamento`.
  - Adiciona modo `Recorrente` sob demanda, permitindo escolher dias da semana (ex.: Seg/Qua/Sex), horário, duração e término definido por quantidade de sessões ou data limite (dentro de um teto seguro).
  - Adiciona etapa de **prévia e resolução de exceções** antes da confirmação: conflitos com agendamentos ativos podem ser pulados (com opção de compensar adicionando nova data ao final da série); datas sobre bloqueios ou fora do expediente podem ser puladas ou confirmadas como encaixe (`isOverbook`).
- **Gestão do ciclo de vida em série:**
  - Permite editar/remarcar ou cancelar com escopo explícito: *"Apenas esta sessão"* ou *"Esta e as próximas"* (preservando sessões passadas/concluídas).
  - Adiciona ação **"Estender série"** para gerar novas sessões futuras a partir da regra da série quando o horizonte estiver acabando.
- **Cobrança desacoplada para séries recorrentes:**
  - Desacopla a cadência da agenda da cadência financeira, suportando 4 modos para séries:
    1. **Sem cobrança agora** (padrão, permitindo vincular ou cobrar depois pelo Drawer).
    2. **1 conta por sessão (1:1)** (gera/mantém vínculo individual por atendimento).
    3. **Cobrança periódica** (cria/vincula uma `AccountRecurrence` existente, ex.: cobrança toda sexta-feira, quinzenal ou mensal).
    4. **Cobrança única / pacote fechado** (cria/vincula 1 `Receivable`, à vista ou parcelada, cobrindo todas as sessões da série).
  - Preserva integralmente a regra de proteção financeira: cancelar ou remarcar sessões (individualmente ou em série) nunca altera nem exclui contas ou recorrências financeiras vinculadas, exibindo aviso destacado com link direto para ajuste manual no financeiro.
- **Experiência visual e rastreabilidade bidirecional (Web Desktop e Mobile Web):**
  - Cards recorrentes na Agenda exibem indicador discreto da posição/série (ex.: `3/12`) e selo financeiro limpo (status da conta no pacote fechado ou indicador de cobrança periódica), com detalhamento completo e links no Drawer de detalhes.
  - Contas a Receber e séries recorrentes financeiras vinculadas a uma `AppointmentSeries` exibem selo de origem da agenda com navegação de volta para a Agenda.

## Capabilities

### New Capabilities
<!-- Nenhuma nova capability isolada; a funcionalidade estende as capabilities existentes de agenda e rastreabilidade financeira. -->

### Modified Capabilities
- `customer-scheduling`: adiciona criação de séries recorrentes com término definido, prévia/resolução de conflitos e bloqueios, edição/cancelamento com escopo individual ou futuro, extensão de série e apresentação visual discreta no calendário e Drawer.
- `scheduling-receivable-traceability`: estende a rastreabilidade além do vínculo 1:1 para suportar cobrança desacoplada de séries recorrentes (sem cobrança, 1:1 por sessão, cobrança única/pacote N:1 via `Receivable` e cobrança periódica via `AccountRecurrence`), mantendo proteção financeira em cancelamentos em série e navegação bidirecional.

## Impact

- **Banco de dados (`backend/prisma/`):** nova tabela `appointment_series`, referência opcional `seriesId` + `seriesOccurrenceIndex` em `Appointment`, referência opcional `appointmentSeriesId` em `Receivable` e `AccountRecurrence`, via migração Prisma versionada.
- **Backend (`backend/src/modules/appointments/`, `receivables/`, `recurrences/`):** novos endpoints de prévia, criação, extensão, atualização em escopo e cancelamento em escopo de séries; extensão de `Receivables` e `Recurrences` para aceitar e expor vínculo com `appointmentSeriesId` respeitando `organizationId` e `Decimal(15,2)`.
- **Frontend (`frontend/src/features/appointments/`, `receivables/`):** evolução de `AppointmentFormDialog` (seletor `Único | Recorrente` + prévia de exceções + opção de cobrança), `CalendarViews` (selo discreto de série), `AppointmentDetailDrawer` (ações em escopo, extensão de série e resumo financeiro da série) e selos de origem da série em Contas a Receber.
- **Escopo fora desta entrega (Non-goals):** pacotes de crédito sem datas definidas (agendamento sob demanda por saldo), recorrência infinita com *lazy catch-up* na Agenda, alteração automática de valores financeiros ao cancelar sessões e aplicativo mobile nativo (`mobile/` / `bff-mobile/`).
