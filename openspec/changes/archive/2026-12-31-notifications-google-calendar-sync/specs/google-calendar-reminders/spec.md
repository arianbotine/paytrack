## ADDED Requirements

### Requirement: Exposição do estado pessoal de Google Calendar nos alertas de vencimento

O endpoint de alertas de vencimento (`GET /notifications/due-alerts`) SHALL enriquecer cada alerta com o estado pessoal de sincronização do Google Calendar do usuário autenticado dentro da organização ativa, sem executar consultas desnecessárias para usuários sem conexão e mantendo isolamento estrito por `organizationId` e `userId`.

#### Scenario: Enriquecimento de alertas para usuário com Google Calendar conectado
- **WHEN** um usuário autenticado com conexão pessoal do Google Calendar (`ACTIVE` ou `REAUTH_REQUIRED`) consulta `GET /notifications/due-alerts` na Organização A
- **THEN** cada alerta retornado inclui o resumo do vínculo de lembrete daquela parcela pertencente ao usuário na Organização A (quando existir) e `accountEligibleFutureInstallmentsCount` indicando exatamente quantas parcelas futuras em aberto (`dueDate >= hoje` e `status != PAID`) daquela conta ainda não possuem vínculo para esse usuário

#### Scenario: Nenhuma exposição de dados de agenda de outros usuários ou organizações
- **WHEN** um usuário consulta `GET /notifications/due-alerts` na Organização A enquanto outro membro da Organização A ou o mesmo usuário na Organização B possui lembretes sincronizados no Google Calendar
- **THEN** a resposta inclui exclusivamente vínculos cujo `organizationId` corresponde à Organização A e cujo `userId` corresponde ao usuário autenticado

#### Scenario: Sem sobrecarga de consulta para usuário sem conexão ao Google Calendar
- **WHEN** um usuário autenticado sem conexão do Google Calendar (`DISCONNECTED`) consulta `GET /notifications/due-alerts`
- **THEN** o backend retorna os alertas normalmente sem carregar vínculos nem contagens de agenda desnecessárias, mantendo compatibilidade integral com o contrato anterior

### Requirement: Sincronização de cache entre operações do Google Calendar e a central de notificações

As operações de agendamento individual, agendamento em lote, reenvio, remoção, desconexão e reconciliação de lembretes do Google Calendar na aplicação web SHALL atualizar o estado refletido na central de notificações de vencimento sem exigir recarregamento manual da página.

#### Scenario: Sincronização feita na central ou na listagem de contas reflete imediatamente em ambas as superfícies
- **WHEN** um usuário sincroniza, reenvia ou remove lembretes de uma conta pelo fluxo da central de notificações ou pelas telas de Contas a Pagar / Contas a Receber
- **THEN** o estado de sincronização exibido tanto na central de notificações quanto nas listagens de contas é atualizado automaticamente na sessão ativa
