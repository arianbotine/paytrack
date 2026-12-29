# Design

## Context

O módulo de agendamentos (`frontend/src/features/appointments/` e `backend/src/modules/appointments/`) já suporta o ciclo de vida completo, encaixes explícitos e remarcação preservando histórico (ver `proposal.md` para motivação).

Três características do estado atual definem o escopo técnico:
1. O backend (`CreateAppointmentDto` / `UpdateAppointmentDto`) já recebe `startsAt` e `endsAt` em ISO/UTC e valida apenas `startsAt < endsAt`, aceitando qualquer duração livre sem alteração de schema. Apenas `AvailabilityQueryDto.durationMinutes` limita `@Min(15)` (com `@Max(480)`).
2. `AppointmentFormDialog.tsx` força o campo de duração a uma lista estática `DURATION_OPTIONS = [15, 30, 45, 60, 90, 120]` (com fallback para `60` ao editar durações fora da lista) e desabilita o campo `Término`.
3. `AppointmentDetailDrawer.tsx` exibe `Confirmar`, `Concluir` e `Faltou` na seção **Atualizar status** e posiciona `Cancelar` isolado no rodapé.

## Goals / Non-Goals

**Goals:**
- Unificar todas as transições de status (`Confirmar`, `Concluir`, `Faltou`, `Cancelar`) em um único bloco no Drawer de detalhes, seguindo os princípios `impeccable` em modo **Operate**.
- Permitir seleção rápida por presets **e** entrada livre de duração (`5`–`480` min) com `Término` editável e sincronização bidirecional sem modos escondidos.
- Sinalizar objetivamente agendamentos em horário anterior ao momento atual via `Alert` inline sem fricção desnecessária (sem checkbox e sem bloqueio).

**Non-Goals:**
- Não alterar `schema.prisma` nem criar migrações de banco de dados.
- Não alterar o fluxo de confirmação do diálogo de cancelamento nem o fluxo de encaixe (`allowOutsideAvailability`).
- Não impedir criação retroativa no backend nem alterar o status inicial (`SCHEDULED`) de agendamentos criados no passado.

## Decisions

### 1. Agrupamento de `Cancelar` no bloco **Atualizar status** (`AppointmentDetailDrawer`)
- **Decisão**: Remover o botão `Cancelar` do rodapé do Drawer e posicioná-lo dentro do `Stack` da seção **Atualizar status** (ao lado de `Confirmar`, `Concluir` e `Faltou` quando `hasStarted`), com `size="small"`, `variant="outlined"`, `color="error"` e ícone `CancelOutlinedIcon`. O clique continua abrindo o `Dialog` de confirmação de cancelamento (`cancelDialogOpen`).
- **Alternativa considerada**: Manter `Cancelar` no rodapé com destaque visual maior. Descartada porque divide ações da mesma categoria ("alterar status do agendamento") em duas regiões distantes, especialmente em mobile `fullScreen`.

### 2. Duração com campo numérico + chips de atalho + `Término` editável bidirecional (`AppointmentFormDialog`)
- **Decisão**:
  - Substituir o `<TextField select>` por um campo numérico `Duração (min)` (`type="number"`, `min=5`, `max=480`) acompanhado logo abaixo por uma linha compacta de `Chip` clicáveis (`15 min`, `30 min`, `45 min`, `1h`, `1h30`, `2h`) reutilizando o mesmo vocabulário visual dos chips de horários disponíveis.
  - Destravar o campo `Término` (`type="time"`):
    - Alterar `Início` mantém a duração atual e recalcula `Término`.
    - Alterar `Duração (min)` (ou clicar em um chip) recalcula `Término`.
    - Alterar `Término` calcula `diffMinutes = endTotal - startTotal`; se válido (`5 <= diffMinutes <= 480`), atualiza `Duração (min)`. Se `Término <= Início` ou duração fora da faixa `[5, 480]`, exibe `helperText` de erro em português e desabilita o envio até correção.
  - Aplicar debounce curto (`300ms`) no `durationMinutes` passado a `useAvailableSlots` para evitar rajadas de requisições enquanto o usuário digita uma duração personalizada, enviando a consulta apenas quando o valor estiver no intervalo válido (`5`–`480`).
  - No backend, ajustar `@Min(5)` em `AvailabilityQueryDto.durationMinutes` (`backend/src/modules/appointments/dto/appointment.dto.ts`).
- **Alternativa considerada**: `<TextField select>` com item `"Personalizada..."` que revela um input condicional. Descartada conforme `impeccable` (modo Operate) por introduzir modo escondido, clique extra e salto de layout ao alternar entre preset e valor livre.

### 3. Aviso inline de horário passado sem checkbox (`AppointmentFormDialog`)
- **Decisão**:
  - Calcular `isPastStartTime` com base em `new Date(\`${date}T${startTime}:00\`).getTime() < Date.now()`.
  - Exibir o aviso quando `isPastStartTime` for verdadeiro **e** (`!isEditing` **ou** o `startsAt` selecionado diferir do `appointment.startsAt` original).
  - Renderizar um `<Alert severity="warning">` com título/texto objetivo em português diretamente abaixo da linha de `Início` / `Término`, garantindo visibilidade imediata tanto no desktop quanto no mobile `fullScreen` quando o usuário ajusta a data/hora.
  - Não exigir checkbox e não desabilitar o botão de submit.
- **Alternativa considerada**: Exigir checkbox de ciência (igual ao encaixe) ou abrir um modal secundário de confirmação. Descartada por decisão do usuário para evitar atrito excessivo em registros retroativos frequentes.

## Risks / Trade-offs

- **Horário cruza a meia-noite ao somar duração alta perto de 23:59** → Validar que o `Término` permaneça no mesmo dia (`startMinutes + durationMinutes <= 23 * 60 + 59`) ou exibir mensagem clara se ultrapassar `23:59`, mantendo coerência com o par de inputs `type="time"` do mesmo dia.
- **Digitação intermediária no campo numérico `Duração (min)` (ex.: apagar tudo ou digitar `"5"` a caminho de `"50"`)** → Manter o estado do input como string (`durationInput`) separada da duração válida (`validDurationMinutes`), evitando que o campo trave ou sobrescreva o que o usuário digita; validar na borda e aplicar debounce antes de chamar `useAvailableSlots`.
- **Diferença de fuso/relógio local ao verificar `startsAt < Date.now()`** → O aviso é puramente orientativo no cliente e não bloqueia o envio, então pequenas diferenças de segundos não quebram o fluxo.
