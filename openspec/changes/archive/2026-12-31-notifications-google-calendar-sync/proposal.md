# Proposal

## Why

Usuários que já conectaram o Google Calendar ao PayTrack precisam hoje sair da Central de Notificações de Vencimento e navegar até Contas a Pagar ou Contas a Receber para descobrir quais contas próximas ao vencimento ainda não estão na agenda e sincronizá-las. Trazer uma experiência moderna, transparente e de baixíssimo esforço diretamente para a Central de Notificações elimina essa fricção sem poluir a interface de quem não utiliza a integração.

## What Changes

- Enriquecer `GET /notifications/due-alerts` com o estado pessoal de sincronização do Google Calendar do usuário autenticado (somente quando o usuário possuir conexão ativa ou com reconexão pendente), incluindo o status do lembrete da parcela e a contagem exata de parcelas futuras em aberto ainda não sincronizadas da respectiva conta.
- Adicionar na Central de Notificações de Vencimento (`NotificationCenter` e `NotificationAlertCard`) uma experiência contextual do Google Calendar **estritamente condicionada à conexão ativa**:
  - **Desconectado (`DISCONNECTED` ou `configured: false`):** nenhuma faixa, filtro, badge ou ação relacionada ao Google Calendar é exibida.
  - **Reconexão necessária (`REAUTH_REQUIRED`):** nenhuma ação de sincronização é exibida; apresenta apenas uma faixa discreta informando a necessidade de reconectar com atalho para `/integrations`.
  - **Conectado (`ACTIVE`):**
    - Faixa contextual compacta no topo da Central exibindo a identidade da agenda (`CalendarColorDot` + nome da agenda), resumo transparente (`X na agenda • Y pendentes • Z vencidas`), filtro rápido (`Todos` / `Pendentes`) e ação em lote (`Sincronizar Y`) que respeita os filtros ativos da Central.
    - Transparência individual em cada card: indicador `Na agenda` (com cor da agenda) quando sincronizado, `Erro agenda` + `Reenviar` quando em `FAILED`, e ação `+ Agenda` apenas para alertas elegíveis (`daysUntilDue >= 0` sem vínculo).
    - Vínculo individual com mínimo esforço: 1 clique direto usando as preferências padrão do usuário quando a conta possuir apenas 1 parcela futura elegível; revisão compacta explícita quando houver múltiplas parcelas futuras elegíveis (evitando surpresas sobre quantos eventos serão criados).
    - Fluxo de revisão em lote (modal compacto no desktop e `fullScreen` no mobile web) deduplicado por conta, listando claramente cada conta a ser sincronizada (com indicação de parcelas futuras extras), resumo de itens ignorados automaticamente (já sincronizados e vencidos), preferências padrão recolhidas sob `"Alterar aviso"` e processamento resiliente com reenvio isolado em caso de falha parcial.
- Invalidar o cache da Central de Notificações nas mutations de Google Calendar (`useGoogleCalendarIntegration`) para manter o status sincronizado entre a Central e as listagens de contas.

## Capabilities

### New Capabilities

### Modified Capabilities
- `due-notifications-center`: Adiciona experiência contextual de visualização, filtragem e sincronização individual e em lote com o Google Calendar na Central de Notificações de Vencimento, condicionada à conexão do usuário e mantendo a hierarquia financeira e ergonomia desktop/mobile.
- `google-calendar-reminders`: Estende a superfície de adesão individual e em lote e a exposição de status pessoal de lembretes para os alertas de vencimento (`GET /notifications/due-alerts`), preservando isolamento multi-tenant, regra de elegibilidade (`dueDate >= hoje` e `status != PAID`) e consistência de cache no frontend.

## Impact

- **Backend (`backend/src/modules/notifications/` e `backend/src/infrastructure/database/repositories/`):**
  - `NotificationsController.getDueAlerts` passa `userId` (`@CurrentUser('sub')`) ao `NotificationsService`.
  - `NotificationsService` consulta a conexão Google Calendar do usuário e, somente quando existir conexão (`ACTIVE` ou `REAUTH_REQUIRED`), enriquece os alertas com `calendarReminder` e `accountEligibleFutureInstallmentsCount` via consultas em lote (sem N+1).
  - Nenhum novo endpoint de escrita nem migração Prisma necessária (reutiliza integralmente os endpoints existentes de agendamento por conta, lote por tipo e reenvio de lembrete).
- **Frontend (`frontend/src/features/notifications/` e `frontend/src/features/integrations/`):**
  - Atualização de tipos e utilitários em `notifications/types` e `notifications/utils/alertPresentation.ts`.
  - Atualização de `NotificationCenter.tsx` e `NotificationAlertCard.tsx`.
  - Novo diálogo/revisão de sincronização da Central (reaproveitando `CalendarColorDot`, `ReminderOffsetsSelector`, `ReminderChannelToggle` e hooks de `useGoogleCalendarIntegration.ts`).
  - Invalidação da query de `due-alerts` nos hooks de mutation de Google Calendar.
  - Testes unitários de apresentação/agrupamento e cobertura de cenários de backend e frontend.
