# google-calendar-reminders Specification

## Purpose

Define o contrato comportamental da integração pessoal com o Google Calendar no PayTrack, cobrindo autorização OAuth 2.0 com agenda secundária dedicada, gestão de preferências pessoais de lembrete, criação de eventos de vencimento por parcela com antecedência configurável, sincronização resiliente do ciclo de vida (incluindo atualizações iniciadas por outros membros da organização) e experiência web de gestão e recuperação de falhas.

## Requirements

### Requirement: Conexão OAuth 2.0 pessoal com agenda dedicada no Google Calendar
O sistema SHALL permitir que qualquer usuário autenticado conecte sua conta pessoal do Google Calendar via OAuth 2.0 Authorization Code com PKCE e `state` assinado, solicitando exclusivamente o escopo mínimo `https://www.googleapis.com/auth/calendar.app.created` (com `access_type=offline` e `prompt=consent`), criando e reutilizando automaticamente uma agenda secundária dedicada denominada `"PayTrack — Vencimentos"` sem ler nem modificar eventos de outras agendas do usuário.

#### Scenario: Conexão inicial cria agenda dedicada e persiste credenciais protegidas
- **WHEN** um usuário autenticado inicia a conexão com o Google Calendar e conclui o consentimento OAuth no Google
- **THEN** o backend valida `state` e PKCE, troca o código por `access_token` e `refresh_token`, cria a agenda secundária `"PayTrack — Vencimentos"` com o fuso horário informado, armazena os tokens criptografados em repouso sem nunca expô-los em respostas ou logs, marca a conexão como `ACTIVE` e redireciona o usuário para `/integrations` com confirmação visual

#### Scenario: Recriação transparente quando a agenda dedicada foi removida manualmente no Google
- **WHEN** o sistema tenta criar um evento na agenda dedicada armazenada e a Google Calendar API retorna `404 Not Found` para o `calendarId`
- **THEN** o sistema cria automaticamente uma nova agenda `"PayTrack — Vencimentos"`, atualiza o `calendarId` persistido na conexão do usuário e conclui a criação do evento

#### Scenario: Falha de consentimento ou state inválido no callback OAuth
- **WHEN** o usuário cancela o consentimento no Google ou o callback recebe um `state` inválido ou expirado
- **THEN** o sistema não persiste nem sobrescreve credenciais e redireciona o usuário para `/integrations` com mensagem clara em português informando o motivo e permitindo tentar novamente

#### Scenario: Desconexão com escolha sobre eventos futuros
- **WHEN** um usuário conectado aciona a desconexão do Google Calendar em `/integrations`
- **THEN** o sistema solicita confirmação permitindo escolher entre manter os eventos já criados ou remover eventos futuros pendentes da agenda dedicada, revoga o acesso quando possível e remove os tokens armazenados da conexão

### Requirement: Gestão pessoal de preferências padrão de lembretes em `/integrations`
O sistema SHALL disponibilizar uma página pessoal `/integrations` acessível pelo menu do perfil de qualquer usuário autenticado, permitindo visualizar o status da conexão (`DISCONNECTED`, `ACTIVE` ou `REAUTH_REQUIRED`), reconectar quando necessário e configurar preferências padrão de lembrete (horário, fuso horário, 1 a 5 antecedências de `0` a `40320` minutos, canal `POPUP`/`EMAIL`/`BOTH` e ativação automática ao criar contas).

#### Scenario: Visualização clara de privacidade antes da primeira conexão
- **WHEN** um usuário sem conexão ativa acessa `/integrations`
- **THEN** a página exibe o estado desconectado, explica de forma concisa que o PayTrack cria uma agenda separada e não lê compromissos pessoais, e oferece a ação primária `"Conectar Google Calendar"`

#### Scenario: Atualização de preferências padrão de lembrete
- **WHEN** um usuário conectado altera o horário padrão (por exemplo para `10:00`), define duas antecedências padrão (`1 dia antes` e `1 hora antes`), escolhe o canal `Notificação e E-mail` e salva
- **THEN** o sistema valida os limites da Google Calendar API (1 a 5 overrides, `0` a `40320` minutos, formato `HH:mm` e fuso IANA válido), persiste as preferências e passa a usá-las como valores iniciais nas próximas criações de contas

#### Scenario: Indicação de reconexão necessária após revogação ou expiração do refresh token
- **WHEN** a Google Calendar API retorna `invalid_grant` ao renovar o token de acesso do usuário
- **THEN** o sistema marca a conexão do usuário como `REAUTH_REQUIRED`, exibe aviso explícito em `/integrations` com ação `"Reconectar"` e preserva as preferências e vínculos de parcelas existentes para retomada após reconexão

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
- **WHEN** o titular de lembretes ativos em uma conta adiciona novas parcelas via fluxo de acréscimo de parcelas
- **THEN** o sistema cria automaticamente eventos correspondentes para as novas parcelas usando a configuração de lembrete já associada à conta

#### Scenario: Falha externa no Google em operações posteriores não bloqueia e permite reenvio manual
- **WHEN** a Google Calendar API retorna erro temporário, timeout ou `429` durante a edição, baixa, estorno ou reenvio de uma parcela já criada
- **THEN** a operação financeira no PayTrack é concluída e persistida integralmente, o vínculo afetado é marcado como `FAILED` com registro resumido do erro e o usuário pode acionar o reenvio manual do lembrete diretamente na listagem de parcelas

#### Scenario: Isolamento multi-tenant nos vínculos e reenvio manual
- **WHEN** um usuário solicita reenvio ou consulta de status de lembretes estando autenticado na Organização A
- **THEN** o sistema restringe a operação estritamente aos vínculos cujo `organizationId` corresponde à Organização A e cujo `userId` corresponde ao usuário autenticado, nunca expondo tokens ou eventos de outros usuários ou organizações
