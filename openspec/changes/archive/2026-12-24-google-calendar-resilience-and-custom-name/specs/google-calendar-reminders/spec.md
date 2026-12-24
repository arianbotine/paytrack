## MODIFIED Requirements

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

## ADDED Requirements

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
