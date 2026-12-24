# google-calendar-reminders Specification

## Purpose

Define o contrato comportamental da integração pessoal com o Google Calendar no PayTrack, cobrindo autorização OAuth 2.0 com agenda secundária dedicada, gestão de preferências pessoais de lembrete, criação de eventos de vencimento por parcela com antecedência configurável, sincronização resiliente do ciclo de vida (incluindo atualizações iniciadas por outros membros da organização) e experiência web de gestão e recuperação de falhas.

## Requirements

### Requirement: Conexão OAuth 2.0 pessoal com agenda dedicada no Google Calendar
O sistema SHALL permitir que qualquer usuário autenticado conecte sua conta pessoal do Google Calendar via OAuth 2.0 Authorization Code com PKCE e `state` assinado usando o escopo `https://www.googleapis.com/auth/calendar.app.created` (`access_type=offline`, `prompt=consent`), gerenciando uma agenda secundária dedicada com nome personalizável (padrão `"PayTrack — Vencimentos"`) e removendo essa agenda ao desconectar, sem acessar outras agendas do usuário.

#### Scenario: Conexão inicial cria agenda dedicada e persiste credenciais protegidas
- **WHEN** um usuário autenticado informa ou confirma o nome da agenda (padrão `"PayTrack — Vencimentos"` ou nome personalizado) ao iniciar a conexão com o Google Calendar e conclui o consentimento OAuth no Google
- **THEN** o backend valida `state` e PKCE, troca o código por `access_token` e `refresh_token`, cria a agenda secundária no Google com o nome escolhido e o fuso horário informado, persiste `calendarId` e `calendarName` junto aos tokens criptografados em repouso sem nunca expô-los em respostas ou logs, marca a conexão como `ACTIVE` e redireciona o usuário para `/integrations` com confirmação visual

#### Scenario: Recriação transparente quando a agenda dedicada foi removida manualmente no Google
- **WHEN** o sistema tenta acessar ou criar um evento na agenda dedicada armazenada e a Google Calendar API retorna `404 Not Found` ou `410 Gone` para o `calendarId`
- **THEN** o sistema cria automaticamente uma nova agenda usando o `calendarName` persistido na conexão do usuário, atualiza o `calendarId` na conexão e conclui a operação

#### Scenario: Falha de consentimento ou state inválido no callback OAuth
- **WHEN** o usuário cancela o consentimento no Google ou o callback recebe um `state` inválido ou expirado
- **THEN** o sistema não persiste nem sobrescreve credenciais e redireciona o usuário para `/integrations` com mensagem clara em português informando o motivo e permitindo tentar novamente

#### Scenario: Desconexão com escolha sobre eventos futuros
- **WHEN** um usuário conectado aciona a desconexão do Google Calendar em `/integrations` e confirma no diálogo
- **THEN** o diálogo informa explicitamente o nome da agenda gerenciada que será excluída junto com todos os eventos nela (futuros e histórico), o backend exclui a agenda dedicada no Google antes de revogar o `refresh_token`, remove todos os vínculos de lembretes e a conexão local do usuário e informa sucesso claro em português

#### Scenario: Desconexão continua resiliente quando a exclusão remota da agenda falha ou o acesso já foi revogado
- **WHEN** um usuário aciona a desconexão e a exclusão remota da agenda no Google falha por acesso já revogado (`invalid_grant`/`401`) ou erro temporário da API externa
- **THEN** o sistema realiza limpeza best-effort quando aplicável, conclui integralmente a remoção dos vínculos e credenciais locais no PayTrack e exibe aviso claro em português informando que a desconexão local foi concluída mas a agenda pode precisar ser removida manualmente no Google Calendar

### Requirement: Gestão pessoal de preferências padrão de lembretes em `/integrations`
O sistema SHALL disponibilizar uma página pessoal `/integrations` acessível pelo menu do perfil de qualquer usuário autenticado, permitindo escolher e visualizar o nome da agenda gerenciada (padrão `"PayTrack — Vencimentos"`), acompanhar o status validado da conexão (`DISCONNECTED`, `ACTIVE` ou `REAUTH_REQUIRED`), reconectar ou verificar manualmente quando necessário e configurar preferências padrão de lembrete.

#### Scenario: Visualização clara de privacidade antes da primeira conexão
- **WHEN** um usuário sem conexão ativa acessa `/integrations`
- **THEN** a página exibe o estado desconectado, explica de forma concisa que o PayTrack cria uma agenda separada e não lê compromissos pessoais, apresenta um campo editável para o nome da agenda pré-preenchido com `"PayTrack — Vencimentos"` e oferece a ação primária `"Conectar Google Calendar"`

#### Scenario: Exibição clara da agenda gerenciada enquanto conectado
- **WHEN** um usuário conectado acessa `/integrations`
- **THEN** o card da integração destaca claramente a conta Google conectada e o nome exato da agenda dedicada atualmente gerenciada pelo PayTrack

#### Scenario: Atualização de preferências padrão de lembrete
- **WHEN** um usuário conectado altera o nome da agenda (até 120 caracteres não vazio), o horário padrão (`HH:mm`), o fuso horário IANA, as antecedências padrão (`1` a `5` entre `0` e `40320` minutos), o canal (`POPUP`/`EMAIL`/`BOTH`) ou a ativação automática e salva
- **THEN** o sistema valida os dados, atualiza o nome da agenda no Google Calendar quando alterado, persiste as preferências e reflete imediatamente o novo nome e preferências em `/integrations`

#### Scenario: Indicação de reconexão necessária após revogação ou expiração do refresh token
- **WHEN** a Google Calendar API retorna `invalid_grant` ao renovar o token de acesso do usuário
- **THEN** o sistema marca a conexão do usuário como `REAUTH_REQUIRED`, exibe aviso explícito em `/integrations` explicando que a autorização expirou ou foi revogada e não pôde ser restaurada automaticamente, com ação primária `"Reconectar Google Calendar"`, preservando as preferências e vínculos de parcelas existentes para retomada após reconexão

### Requirement: Validação ativa, auto-recuperação e consistência bilateral ao acessar `/integrations`
Ao acessar `/integrations` (ou acionar `"Verificar conexão"`), o sistema SHALL validar a conexão registrada contra a Google Calendar API sem impactar o status leve usado em Contas a Pagar e a Receber, tentando auto-recuperar credenciais, agenda e lembretes em aberto de forma bilateral e exibindo feedback claro em português em caso de falha.

#### Scenario: Validação confirma conexão saudável sem ruído visual
- **WHEN** um usuário com conexão ativa e saudável acessa `/integrations`
- **THEN** o sistema exibe um indicador discreto durante a verificação, confirma na Google Calendar API que o token e a agenda dedicada estão válidos e exibe o status `"Conectado"` sem alertas de erro

#### Scenario: Renovação silenciosa de token e recuperação automática de `REAUTH_REQUIRED`
- **WHEN** o usuário acessa `/integrations` com `access_token` expirado ou invalidado no Google (retornando `401`), mas com `refresh_token` ainda válido (inclusive se o status local estava `REAUTH_REQUIRED`)
- **THEN** o sistema renova o `access_token` automaticamente via `refresh_token`, confirma acesso à agenda dedicada, atualiza a conexão para `ACTIVE` limpando `lastError`, reconcilia eventuais lembretes pendentes e informa que a conexão foi validada e restaurada

#### Scenario: Falha de autorização durante validação avisa claramente o usuário
- **WHEN** o usuário acessa `/integrations` e a tentativa de renovação do token falha com `invalid_grant` ou autorização revogada
- **THEN** o sistema marca a conexão como `REAUTH_REQUIRED`, persiste uma mensagem clara em português em `lastError` e exibe na tela um alerta explícito explicando o ocorrido e oferecendo o botão `"Reconectar Google Calendar"`

#### Scenario: Indisponibilidade temporária do Google não corrompe conexão ativa
- **WHEN** o usuário acessa `/integrations` e a Google Calendar API falha por timeout, erro de rede, `429` ou `5xx`
- **THEN** o sistema NÃO altera uma conexão `ACTIVE` para `REAUTH_REQUIRED` e exibe na tela um aviso claro em português informando que não foi possível validar a conexão com o Google no momento, com ação `"Tentar validar novamente"`

#### Scenario: Agenda dedicada apagada manualmente no Google é recriada com ressincronização bilateral dos lembretes em aberto
- **WHEN** a validação em `/integrations` recebe `404` ou `410` ao consultar a agenda dedicada do usuário no Google
- **THEN** o sistema recria automaticamente a agenda no Google usando o `calendarName` persistido do usuário, atualiza o `calendarId`, recria na nova agenda os eventos de todas as parcelas em aberto (`PENDING` ou `PARTIAL`) vinculadas a esse usuário, remove vínculos órfãos de parcelas já quitadas (`PAID`) sem recriar eventos passados e exibe aviso informativo em `/integrations` detalhando a recuperação

#### Scenario: Consistência bilateral reconcilia lembretes com falha, eventos em aberto removidos manualmente e renomeação feita no Google
- **WHEN** a validação em `/integrations` confirma a existência da agenda dedicada no Google e detecta: (a) nome da agenda alterado diretamente no Google, (b) lembretes locais em `PENDING`, `FAILED` ou `REAUTH_REQUIRED`, ou (c) eventos de parcelas em aberto (`PENDING`/`PARTIAL`) marcados como `SYNCED` que foram excluídos manualmente na agenda do Google
- **THEN** o sistema sincroniza o novo `calendarName` no banco local, reenvia/recria automaticamente os eventos das parcelas em aberto afetadas mantendo o isolamento multi-tenant de cada organização vinculada, limpa vínculos órfãos de parcelas `PAID` ausentes no Google e exibe resumo claro em `/integrations` sobre o que foi reconciliado (e eventuais falhas parciais)

### Requirement: Criação de eventos de vencimento por parcela com antecedência configurável
Quando o usuário solicita lembrete no Google Calendar na criação de uma Conta a Pagar ou Conta a Receber, o sistema SHALL criar um evento na agenda `"PayTrack — Vencimentos"` para cada parcela que nascer `PENDING`, usando horário configurável (`start.dateTime`/`end.dateTime` de 30 minutos no fuso da conexão), `reminders.useDefault: false` com 1 a 5 `overrides` (`0` a `40320` minutos) e identificação da organização, contraparte, parcela e valor em `R$`.

#### Scenario: Criação de conta parcelada com lembrete gera um evento por parcela pendente
- **WHEN** um usuário conectado cria uma Conta a Pagar em `3x` para um fornecedor com lembrete habilitado para `1 dia antes` às `09:00`
- **THEN** o sistema salva a conta e as 3 parcelas normalmente, cria 3 eventos individuais na agenda dedicada com título identificando a organização ativa, contraparte, índice da parcela (`1/3`, `2/3`, `3/3`) e valor em `R$`, configura `reminders.useDefault: false` com `overrides` de `1440` minutos e armazena o vínculo (`organizationId`, `userId`, parcela, `googleEventId` e `syncStatus = SYNCED`)

#### Scenario: Parcelas já quitadas na criação não geram lembrete
- **WHEN** um usuário cria uma conta em `3x` com lembrete habilitado e ativa a baixa imediata para a 1ª parcela
- **THEN** o sistema cria eventos no Google Calendar apenas para as parcelas `2/3` e `3/3` (pendentes), não gerando evento para a parcela `1/3` que nasceu `PAID`

#### Scenario: Falha ao agendar lembrete na criação impede falso positivo e reverte com segurança
- **WHEN** um usuário cria uma conta com lembrete no Google Calendar explicitamente marcado e ocorre falha de pré-validação (conexão ausente ou `REAUTH_REQUIRED`) ou erro ao criar qualquer evento na Google Calendar API
- **THEN** o sistema realiza limpeza best-effort de eventuais eventos já inseridos no Google naquela tentativa, reverte integralmente a criação da conta no banco de dados (sem deixar conta nem lembretes órfãos) e retorna erro explícito (`GOOGLE_CALENDAR_REAUTH_REQUIRED` ou `GOOGLE_CALENDAR_REMINDER_FAILED`) informando em português que a conta não foi criada e que o usuário pode tentar novamente, reconectar ou desmarcar o lembrete para prosseguir sem ele

#### Scenario: Validação de limites da Google Calendar API no payload de lembrete
- **WHEN** uma requisição de criação de conta solicita lembrete com mais de 5 antecedências ou com antecedência fora do intervalo `0` a `40320` minutos
- **THEN** o backend rejeita a requisição com erro `400 Bad Request` e mensagem explicativa em português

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
