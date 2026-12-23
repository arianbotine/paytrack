# Spec Delta

## ADDED Requirements

### Requirement: Adesão a lembretes de contas existentes por qualquer membro da organização
O sistema SHALL permitir que qualquer usuário autenticado membro da organização ativa (`OWNER`, `ADMIN`, `ACCOUNTANT` ou `VIEWER`) com conexão ativa ao Google Calendar adicione lembretes para uma conta a pagar ou a receber existente em sua agenda dedicada `"PayTrack — Vencimentos"`, agendando eventos exclusivamente para parcelas em aberto que ainda não venceram (`dueDate` igual ou posterior ao dia atual) e que ainda não possuam vínculo de lembrete para aquele usuário.

#### Scenario: Membro que não criou a conta adiciona lembretes para parcelas futuras em aberto
- **WHEN** um usuário da organização (incluindo `VIEWER`) com Google Calendar ativo aciona a adição de lembretes para uma conta existente com 4 parcelas (1 paga, 1 vencida e 2 futuras em aberto)
- **THEN** o sistema cria eventos na agenda `"PayTrack — Vencimentos"` do usuário solicitante apenas para as 2 parcelas futuras em aberto, ignora a parcela paga e a parcela vencida, armazena os vínculos com `organizationId` da organização ativa e `userId` do solicitante, e retorna o resumo da operação indicando quantas parcelas foram sincronizadas e quantas foram ignoradas

#### Scenario: Parcela com vencimento no dia atual é considerada elegível
- **WHEN** um usuário solicita adicionar lembretes para uma conta cuja parcela em aberto vence na data atual (hoje)
- **THEN** o sistema inclui essa parcela no agendamento e cria o evento correspondente na agenda dedicada do usuário

#### Scenario: Conta sem parcelas futuras em aberto não cria eventos
- **WHEN** um usuário solicita adicionar lembretes para uma conta cujas parcelas estão todas quitadas ou vencidas
- **THEN** o sistema não cria nenhum evento no Google Calendar e informa de forma clara em português que não há parcelas futuras em aberto elegíveis para lembrete

#### Scenario: Adesão idempotente evita lembretes duplicados
- **WHEN** um usuário solicita adicionar lembretes para uma conta onde parte ou todas as parcelas futuras já possuem lembrete vinculado para esse mesmo usuário
- **THEN** o sistema não duplica eventos para parcelas já vinculadas, agendando apenas eventuais parcelas futuras ainda sem vínculo (ou retornando que todas as parcelas futuras já estão integradas)

#### Scenario: Personalização opcional de horário, antecedências e canal no diálogo da conta
- **WHEN** um usuário abre o diálogo de adição de lembrete por conta na interface web
- **THEN** o diálogo inicia pré-preenchido com as preferências padrão do usuário (`/integrations`), exibe o resumo de quantas parcelas futuras receberão lembrete e quantas vencidas, pagas ou já integradas serão ignoradas, e permite confirmar com os padrões ou ajustar horário, antecedências (`1` a `5` entre `0` e `40320` minutos) e canal (`POPUP`, `EMAIL` ou `BOTH`) antes de enviar

#### Scenario: Isolamento multi-tenant e validação de conexão na adesão por conta
- **WHEN** um usuário tenta adicionar lembretes para uma conta que não pertence à organização ativa no token ou estando com conexão ausente/`REAUTH_REQUIRED`
- **THEN** o sistema rejeita a requisição com erro explícito (`404 Not Found` para conta fora da organização ativa ou `GOOGLE_CALENDAR_REAUTH_REQUIRED` quando a conexão exigir reconexão), sem criar registros nem expor dados de outra organização

### Requirement: Adesão em lote a lembretes com processamento resiliente por conta
O sistema SHALL permitir que qualquer usuário autenticado da organização ativa com conexão ativa ao Google Calendar selecione múltiplas contas a pagar ou a receber na listagem web e adicione lembretes em lote para todas as contas selecionadas, processando cada conta de forma isolada e resiliente para que sucessos prossigam normalmente e falhas sejam sinalizadas individualmente com opção de nova tentativa.

#### Scenario: Seleção múltipla permite adicionar lembretes em lote na barra flutuante
- **WHEN** um usuário com Google Calendar ativo (incluindo `VIEWER`) seleciona múltiplas contas na tabela de contas a pagar ou a receber
- **THEN** a barra flutuante de seleção em lote exibe a ação **"Adicionar ao Google Calendar"** (junto à baixa em lote quando o usuário possuir permissão de pagamento, ou como ação principal para `VIEWER`), abrindo o diálogo pré-preenchido com o resumo consolidado das contas e parcelas futuras elegíveis

#### Scenario: Processamento resiliente preserva contas bem-sucedidas e sinaliza falhas para nova tentativa
- **WHEN** um lote com 3 contas é enviado para agendamento no Google Calendar e 2 contas são sincronizadas com sucesso enquanto 1 conta falha por erro externo
- **THEN** o sistema conclui e persiste os lembretes das 2 contas bem-sucedidas sem revertê-las, atualiza imediatamente o indicador visual dessas 2 contas na listagem, e exibe no diálogo quais contas falharam com o motivo em português e ação **"Tentar novamente"** restrita apenas às contas com falha

#### Scenario: Lote com contas já integradas ou sem parcelas futuras ignora-as sem erro
- **WHEN** um usuário seleciona múltiplas contas incluindo uma conta já totalmente integrada ou sem parcelas futuras em aberto
- **THEN** o sistema agenda apenas as parcelas futuras elegíveis ainda sem vínculo das demais contas, não cria duplicatas e informa no resumo quantas contas foram integradas e quantas foram ignoradas

#### Scenario: Isolamento multi-tenant no agendamento em lote
- **WHEN** uma requisição em lote inclui um `accountId` inexistente ou pertencente a outra organização
- **THEN** o sistema registra falha isolada de conta não encontrada apenas para esse identificador sem expor dados de outra organização e sem impedir o processamento das demais contas válidas da organização ativa

### Requirement: Feedback visual de integração com Google Calendar no nível da conta
A interface web de contas a pagar e a receber SHALL exibir, diretamente na linha da conta (desktop) e no cabeçalho/card da conta (mobile web), o estado da integração com o Google Calendar do usuário logado sem exigir expandir as parcelas, prevenindo solicitações duplicadas e orientando a ação apropriada.

#### Scenario: Conta totalmente integrada exibe indicador visual e evita duplicação
- **WHEN** todas as parcelas futuras em aberto de uma conta já possuem lembrete `SYNCED` para o usuário logado
- **THEN** a linha/card da conta exibe indicador visual discreto de conta integrada ao Google Calendar com tooltip resumindo as parcelas sincronizadas e não oferece ação duplicada de adicionar lembretes

#### Scenario: Conta com novas parcelas futuras sem lembrete indica integração parcial
- **WHEN** uma conta possui ao menos uma parcela sincronizada para o usuário logado e ao menos uma parcela futura em aberto ainda sem lembrete
- **THEN** a linha/card da conta sinaliza integração parcial e mantém disponível a ação para sincronizar apenas as parcelas futuras restantes

#### Scenario: Conta com falha ou necessidade de reconexão destaca alerta no nível da conta
- **WHEN** qualquer parcela da conta possui vínculo do usuário logado em status `FAILED` ou `REAUTH_REQUIRED`
- **THEN** a linha/card da conta exibe indicador visual de alerta/erro com orientação clara em português para reenviar o lembrete ou reconectar em `/integrations`

#### Scenario: Usuário `VIEWER` com Google Calendar conectado vê a ação de acompanhar a conta
- **WHEN** um usuário com papel `VIEWER` e Google Calendar ativo visualiza uma conta com parcelas futuras em aberto ainda não integradas em sua agenda
- **THEN** a listagem exibe a ação **"Adicionar ao Google Calendar"** na conta mesmo sem permissões de edição, baixa ou exclusão financeira

#### Scenario: Usuário com Google Calendar desconectado não sofre poluição visual
- **WHEN** um usuário sem conexão ativa no Google Calendar visualiza a listagem de contas
- **THEN** as linhas e cards das contas não exibem badges de erro ou ações quebradas de lembrete

## MODIFIED Requirements

### Requirement: Sincronização resiliente do ciclo de vida e isolamento multi-tenant
O sistema SHALL manter os eventos vinculados no Google Calendar sincronizados com alterações subsequentes da conta ou parcela — mesmo quando executadas por outro membro da mesma organização — sem bloquear operações financeiras posteriores (edição, baixa, estorno ou exclusão) quando a comunicação com o Google falhar, registrando o status de sincronização por vínculo (`PENDING`, `SYNCED`, `FAILED`, `REAUTH_REQUIRED`) e respeitando o isolamento multi-tenant por `organizationId`.

#### Scenario: Edição de vencimento, valor ou observações atualiza o evento existente
- **WHEN** qualquer membro autorizado da organização altera a data de vencimento, o valor ou as observações de uma parcela que possui lembrete sincronizado
- **THEN** o sistema atualiza o evento correspondente no Google Calendar do titular do lembrete com os novos dados e mantém o status `SYNCED`

#### Scenario: Baixa parcial atualiza o saldo pendente no evento
- **WHEN** um pagamento parcial altera o status da parcela para `PARTIAL`
- **THEN** o sistema atualiza o título e a descrição do evento no Google Calendar refletindo o valor restante em aberto, preservando os alarmes configurados

#### Scenario: Quitação total marca o evento como pago e remove os alarmes
- **WHEN** uma parcela vinculada a um lembrete atinge o status `PAID` (seja pelo criador da conta ou por outro membro da organização)
- **THEN** o sistema atualiza o evento correspondente no Google Calendar do titular do lembrete prefixando o título com `[PAGO] ` e definindo `reminders: { useDefault: false, overrides: [] }` para manter histórico visual sem disparar alarmes

#### Scenario: Estorno de pagamento reativa evento e alarmes
- **WHEN** um pagamento é excluído e a parcela retorna de `PAID` para `PENDING` ou `PARTIAL`
- **THEN** o sistema atualiza o evento vinculado removendo o prefixo `[PAGO] `, restaurando o saldo pendente e reaplicando os `reminders.overrides` originais do vínculo

#### Scenario: Exclusão de parcela ou conta remove eventos do Google Calendar
- **WHEN** uma parcela ou conta inteira é excluída na organização
- **THEN** o sistema remove os eventos correspondentes no Google Calendar dos titulares vinculados (best-effort) e remove os registros de vínculo no banco

#### Scenario: Adição de novas parcelas herda lembrete quando a conta possui vínculo ativo do usuário
- **WHEN** o titular de lembretes ativos em uma conta adiciona novas parcelas não vencidas via fluxo de acréscimo de parcelas
- **THEN** o sistema cria automaticamente eventos correspondentes para as novas parcelas não vencidas usando a configuração de lembrete já associada à conta

#### Scenario: Adição de novas parcelas propaga lembrete para todos os seguidores ativos da conta
- **WHEN** novas parcelas são acrescentadas a uma conta existente na qual outros membros da organização também possuem vínculos de lembrete ativos
- **THEN** o sistema cria automaticamente eventos correspondentes apenas para as novas parcelas não vencidas na agenda de cada usuário seguidor, utilizando a configuração de lembrete mais recente associada àquela conta por cada usuário

#### Scenario: Falha externa no Google em operações posteriores não bloqueia e permite reenvio manual
- **WHEN** a Google Calendar API retorna erro temporário, timeout ou `429` durante a edição, baixa, estorno ou reenvio de uma parcela já criada
- **THEN** a operação financeira no PayTrack é concluída e persistida integralmente, o vínculo afetado é marcado como `FAILED` com registro resumido do erro e o usuário pode acionar o reenvio manual do lembrete diretamente na listagem de parcelas

#### Scenario: Isolamento multi-tenant nos vínculos e reenvio manual
- **WHEN** um usuário solicita reenvio ou consulta de status de lembretes estando autenticado na Organização A
- **THEN** o sistema restringe a operação estritamente aos vínculos cujo `organizationId` corresponde à Organização A e cujo `userId` corresponde ao usuário autenticado, nunca expondo tokens ou eventos de outros usuários ou organizações
