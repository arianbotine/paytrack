# Design

## Context

Veja [proposal.md](./proposal.md) para motivação e escopo.

No estado atual do módulo `backend/src/modules/integrations/google-calendar/`:
- `UserGoogleCalendarConnection` (`backend/prisma/schema.prisma`) persiste `calendarId`, mas não persiste `calendarName`; `GoogleCalendarOAuthService.getStatus()` retorna sempre a constante `DEDICATED_CALENDAR_SUMMARY` (`"PayTrack — Vencimentos"`).
- `GoogleCalendarOAuthService.disconnect()` opcionalmente remove eventos futuros um a um, mas nunca chama `DELETE /calendars/{calendarId}`, deixando a agenda secundária órfã no Google.
- `GET /integrations/google-calendar/status` apenas consulta o PostgreSQL e é reutilizado em 4 pontos do frontend (`PayablesPage`, `ReceivablesPage`, `AccountFormDialog` e `GoogleCalendarCard`).
- `CalendarReminderSyncService` já implementa `syncSingleRecord()` com recuperação de `404` em eventos/agenda e concorrência controlada (`MAX_CONCURRENT_GOOGLE_CALLS = 4`), operando sobre `CalendarReminderEvent` que já carrega `organizationId` e contexto completo da conta/parcela.

Restrições relevantes:
- O escopo OAuth atual (`https://www.googleapis.com/auth/calendar.app.created openid email`) já concede permissão total sobre agendas secundárias criadas pelo aplicativo (`calendars.get`, `calendars.patch`, `calendars.delete`, `events.list`, `events.insert`, `events.patch`, `events.delete`), sem exigir ampliação de escopos nem nova aprovação de segurança no Google.
- A conexão Google Calendar é pessoal por usuário (`userId` único), enquanto cada `CalendarReminderEvent` pertence a `(organizationId, userId, installmentId)`.

## Goals / Non-Goals

**Goals:**
- Persistir e propagar `calendarName` ponta a ponta (OAuth `state`, criação/recriação/renomeação da agenda no Google, resposta de status e UI de `/integrations`).
- Garantir desconexão limpa com exclusão da agenda dedicada antes da revogação do token, eliminando duplicação em reconexões futuras.
- Fornecer validação ativa com auto-recuperação e reconciliação bilateral acionada exclusivamente em `/integrations` (sem penalizar o `GET /status` leve das listagens financeiras).
- Garantir UX clara em modo **Operate** (alinhada à skill `impeccable`) em `/integrations`: feedback honesto por causa da falha, ausência de saltos de layout durante validação e ações diretas de recuperação.

**Non-Goals:**
- Não introduzir webhooks push do Google Calendar (`events.watch`) nem jobs cron em segundo plano para polling contínuo.
- Não recriar eventos históricos de parcelas já quitadas (`PAID`) quando a agenda ou evento passado for removido manualmente no Google.
- Não alterar o escopo OAuth (`calendar.app.created`) nem acessar agendas pessoais primárias do usuário.
- Não alterar o app `mobile/` nem o `bff-mobile/` (a tela de integrações existe apenas no `frontend/` web).

## Decisions

### 1. Persistência de `calendar_name` via migração Prisma versionada
- **Decisão:** Adicionar `calendarName String @default("PayTrack — Vencimentos") @map("calendar_name") @db.VarChar(120)` em `UserGoogleCalendarConnection` com migração versionada em `backend/prisma/migrations/`.
- **Racional:** Evita consultas extras ao Google apenas para exibir o nome da agenda em `/integrations` ou ao recriar a agenda após `404/410`. Conexões já existentes no banco herdam automaticamente `"PayTrack — Vencimentos"` sem migração de dados destrutiva.
- **Alternativa descartada:** Consultar `GET /calendars/{calendarId}` em todo `GET /status` — adicionaria latência em Contas a Pagar/Receber e falharia quando o Google estiver indisponível.

### 2. Transporte seguro de `calendarName` no `OAuthStatePayload` e normalização
- **Decisão:** Incluir `calendarName?: string` em `CreateConnectUrlDto` e no `OAuthStatePayload` assinado/criptografado via `TokenCryptoService.signState()`. Normalizar com `.trim()`, fallback para `DEDICATED_CALENDAR_SUMMARY` se vazio e limite de 120 caracteres.
- **Racional:** Mantém o fluxo OAuth stateless e protegido contra adulteração, sem precisar criar tabela temporária de pré-conexão.
- **Renomeação pós-conexão:** Permitir `calendarName` também em `UpdateGoogleCalendarPreferencesDto`. Quando o nome mudar em `PATCH /preferences`, chamar `PATCH /calendars/{calendarId}` (`{ summary }`) no Google antes de persistir no banco (se a agenda retornar `404/410`, recriar com o novo nome; se o token falhar com `invalid_grant`, marcar `REAUTH_REQUIRED` e retornar erro explícito).

### 3. Desconexão limpa com exclusão da agenda antes da revogação do token
- **Decisão:** Em `GoogleCalendarOAuthService.disconnect(userId)`:
  1. Obter `access_token` válido (com tentativa de refresh se expirado).
  2. Chamar `DELETE /calendars/{calendarId}`. Tratar `200`, `204`, `404` e `410` como `calendarDeleted = true`.
  3. Em erro inesperado no `DELETE` da agenda (não-401/404/410), executar fallback best-effort deletando eventos futuros pendentes e retornar `calendarDeleted = false`.
  4. Em falha de obtenção de token (ex.: `invalid_grant`), manter `calendarDeleted = false` e prosseguir.
  5. **Somente após** a tentativa de exclusão da agenda, revogar o `refresh_token` (best-effort).
  6. Remover todos os `CalendarReminderEvent` do `userId` e remover o registro `UserGoogleCalendarConnection`.
- **Racional:** Excluir a agenda remove todos os eventos (futuros e passados) em uma única chamada atômica e impede que uma nova conexão crie uma segunda agenda. Revogar o token antes invalidaria a própria chamada de exclusão.
- **Compatibilidade:** Manter o campo `removeFutureEvents` opcional no DTO de entrada (ignorado na lógica) e retornar `{ disconnected: true, calendarDeleted: boolean, removedEventsCount: number }` para que clientes existentes não quebrem e o frontend exiba a notificação adequada.

### 4. Endpoint dedicado `POST /integrations/google-calendar/validate` separado de `GET /status`
- **Decisão:** Criar `POST /integrations/google-calendar/validate` (com `@SkipOrganizationCheck()`, `@ApiBearerAuth()`) chamado ao montar `/integrations` e pelo botão **"Verificar conexão"**. Manter `GET /integrations/google-calendar/status` exclusivamente local (leitura de banco).
- **Racional:** `useGoogleCalendarIntegration()` é usado em `PayablesPage`, `ReceivablesPage` e `AccountFormDialog`. Separar a validação ativa evita latência e consumo de cota da Google API na navegação financeira diária, e usa `POST` por ser uma operação que pode mutar estado (renovar tokens, recriar agenda, atualizar status/nome e reconciliar lembretes).
- **Alternativa descartada:** Adicionar validação ativa diretamente em `GET /status` — degradaria todas as listagens financeiras e violaria idempotência de `GET`.

### 5. Fluxo de validação com retry forçado de `refresh_token` e distinção de erros
- **Decisão:** Adicionar um parâmetro `forceRefresh = false` em `ensureValidAccessToken(connection, { forceRefresh })`. Na validação:
  1. Se não há conexão no banco, retornar `{ status: getStatus(), validation: { outcome: 'DISCONNECTED', ... } }`.
  2. Obter `access_token` via `ensureValidAccessToken(connection)`.
  3. Chamar `GET /calendars/{calendarId}`.
  4. Se retornar `401`: repetir `ensureValidAccessToken(connection, { forceRefresh: true })` uma única vez e refazer `GET /calendars/{calendarId}`.
     - Se o refresh falhar com `invalid_grant` ou a segunda chamada retornar `401`: marcar `REAUTH_REQUIRED` no banco com mensagem clara em português e retornar `outcome: 'REAUTH_REQUIRED'`.
  5. Se qualquer chamada falhar por erro transitório (timeout, rede, `429`, `5xx`): **não** alterar o status `ACTIVE` no banco; retornar `outcome: 'TRANSIENT_ERROR'` com mensagem amigável em português.
  6. Se `GET /calendars/{calendarId}` retornar `404` ou `410`: recriar a agenda via `recreateDedicatedCalendar(connection, accessToken)` usando `connection.calendarName`, marcar `calendarRecreated = true`, e acionar reconciliação completa (tratando todos os eventos anteriores como ausentes no Google).
  7. Se `200 OK`: se `connection.status !== ACTIVE` ou `connection.lastError !== null`, atualizar para `ACTIVE` e limpar `lastError` (`tokenRecovered = true`); se `calendar.summary` divergir de `connection.calendarName`, atualizar `calendarName` no banco (`calendarNameSynced = true`).

### 6. Reconciliação bilateral de lembretes durante a validação
- **Decisão:** Após confirmar (ou recriar) a agenda dedicada na validação, executar `CalendarReminderSyncService.reconcileUserReminders(connection, accessToken, { calendarRecreated })`:
  - Buscar todos os `CalendarReminderEventWithContext` do `userId` (respeitando cada `organizationId` já armazenado no registro).
  - Se `!calendarRecreated`: consultar `GET /calendars/{calendarId}/events?fields=items(id,status),nextPageToken&maxResults=2500&singleEvents=false` (paginando por `nextPageToken` se houver) para montar um `Set<string>` dos IDs de eventos ativos (`status !== 'cancelled'`) presentes na agenda dedicada.
  - Classificar cada registro local:
    - **Parcela já quitada (`PAID`):**
      - Se `calendarRecreated` ou (`googleEventId` ausente no `Set` do Google): remover o vínculo órfão do banco (`deleteByIds`) sem recriar evento passado.
      - Se `syncStatus` for `PENDING`/`FAILED`/`REAUTH_REQUIRED` e o evento ainda existir: sincronizar para garantir `[PAGO]` sem alarmes.
    - **Parcela em aberto (`PENDING` ou `PARTIAL`):**
      - Se `calendarRecreated` ou `!googleEventId` ou `!remoteEventIds.has(googleEventId)`: limpar `googleEventId` (passar como ausente) e sincronizar via `syncSingleRecord()` para recriar o evento na agenda.
      - Se `syncStatus` for `PENDING`, `FAILED` ou `REAUTH_REQUIRED`: sincronizar via `syncSingleRecord()`.
  - Retornar contadores resumidos na resposta de validação: `reconciledCount`, `recreatedEventsCount`, `cleanedOrphanCount`, `failedReconcileCount`.
- **Racional:** Uma única chamada `events.list` com `fields=items(id,status),nextPageToken` sobre a agenda dedicada (que só contém eventos do PayTrack) é leve e detecta com precisão eventos apagados manualmente pelo usuário no Google, garantindo consistência bilateral sem recriar histórico pago.

### 7. UX de `/integrations` (modo Operate — `impeccable`)
- **Decisão:**
  - **Estado `DISCONNECTED`:** explicar privacidade da agenda separada, exibir `TextField` `"Nome da agenda no Google Calendar"` pré-preenchido com `"PayTrack — Vencimentos"` (helper text informando que pode ser personalizado agora ou depois) e botão primário `"Conectar Google Calendar"`.
  - **Estado conectado (`ACTIVE` / `REAUTH_REQUIRED`):**
    - Ao montar `/integrations`, disparar a validação automaticamente (uma vez por montagem/retorno de OAuth) e mostrar um indicador discreto (`LinearProgress` fino ou chip/texto `"Verificando conexão..."`) sem substituir o card por skeleton (zero layout shift).
    - No bloco de resumo da conta conectada, destacar claramente **Conta Google** e **Agenda gerenciada: `<calendarName>`**, acompanhados de ação secundária **"Verificar conexão"** e ação destrutiva **"Desconectar"**.
    - Alertas diferenciados por causa:
      - `REAUTH_REQUIRED`: `Alert` `warning`/`error` explicando que a autorização expirou ou foi revogada e não pôde ser reconectada automaticamente, com CTA **"Reconectar Google Calendar"**.
      - `TRANSIENT_ERROR`: `Alert` `warning` explicando instabilidade temporária ao consultar o Google, com CTA **"Tentar validar novamente"**.
      - Auto-recuperação (`calendarRecreated`, `tokenRecovered`, `calendarNameSynced` ou `reconciledCount > 0`): `Alert` `info` (ou `warning` se `failedReconcileCount > 0`) resumindo de forma objetiva o que foi restaurado/sincronizado.
    - No formulário de preferências: incluir campo `"Nome da agenda"` editável junto às demais preferências padrão.
    - No diálogo de desconexão: remover o checkbox e apresentar copy direta citando o nome real da agenda (`data.calendarName`) que será excluída junto com todos os eventos nela.

## Risks / Trade-offs

- **[Latência na abertura de `/integrations` quando há muitos eventos a reconciliar]** → O card renderiza imediatamente com o estado em cache do `GET /status` enquanto `POST /validate` roda em paralelo com indicador discreto; a reconciliação usa `MAX_CONCURRENT_GOOGLE_CALLS = 4` e só faz `events.list` se o usuário tiver ao menos 1 vínculo no banco.
- **[Dependência circular entre `GoogleCalendarOAuthService` e `CalendarReminderSyncService`]** → `CalendarReminderSyncService` já injeta `GoogleCalendarOAuthService`. Para evitar dependência circular, o endpoint `POST /validate` no `GoogleCalendarController` pode orquestrar `oauthService.validateConnection(userId)` + `syncService.reconcileUserReminders(...)` (ou extrair a coordenação para um método no `CalendarReminderSyncService`), mantendo o grafo de injeção acíclico.
- **[Falha parcial na reconciliação de dezenas de lembretes após recriação da agenda]** → Cada lembrete é processado isoladamente com `syncSingleRecord()`; os bem-sucedidos ficam `SYNCED`, os que falharem ficam marcados `FAILED` e o resumo da validação informa quantos falharam para nova tentativa.
- **[Usuário desconecta com token já revogado no Google]** → Não há como chamar `DELETE /calendars/{calendarId}` sem token válido; o backend conclui a desconexão local sem bloquear o usuário e retorna `calendarDeleted: false` para que a UI oriente a remoção manual se a agenda ainda existir no Google.

## Migration Plan

1. Gerar migração Prisma versionada adicionando `calendar_name VARCHAR(120) NOT NULL DEFAULT 'PayTrack — Vencimentos'` à tabela `user_google_calendar_connections`.
2. Aplicar migração antes do deploy da nova versão do backend (compatível com dados existentes pelo `DEFAULT`).
3. Rollback: seguro removendo a coluna `calendar_name` se necessário, sem impacto nas tabelas financeiras nem nos vínculos de lembretes.
