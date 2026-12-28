## ADDED Requirements

### Requirement: Inscrição e cancelamento de inscrição em séries recorrentes no Google Calendar
O sistema SHALL permitir que qualquer usuário autenticado membro da organização ativa (`OWNER`, `ADMIN`, `ACCOUNTANT` ou `VIEWER`) com conexão ativa ao Google Calendar se inscreva em uma série recorrente `ACTIVE` (posteriormente à criação da série) para receber eventos de vencimento em sua agenda dedicada, podendo também cancelar a inscrição a qualquer momento sem perder o histórico de ocorrências já quitadas ou passadas.

#### Scenario: Inscrição em série recorrente ativa agenda ocorrências futuras em aberto
- **WHEN** um usuário autenticado da organização ativa (incluindo `VIEWER`) com Google Calendar conectado solicita inscrição em uma série recorrente `ACTIVE` confirmando ou ajustando horário, antecedências (`1` a `5` entre `0` e `40320` minutos) e canal (`POPUP`, `EMAIL` ou `BOTH`)
- **THEN** o sistema valida o pertencimento da série à organização ativa e a validade da conexão, persiste a assinatura pessoal da série (`organizationId`, `recurrenceId`, `userId` e preferências escolhidas), agenda de forma resiliente os eventos na agenda dedicada para todas as ocorrências futuras em aberto (`dueDate` igual ou posterior ao dia atual e status diferente de `PAID`) ainda sem vínculo para esse usuário e retorna o resumo exato de ocorrências sincronizadas, ignoradas e com falha

#### Scenario: Inscrição é idempotente e não duplica eventos já vinculados
- **WHEN** um usuário já inscrito ou que já possui eventos vinculados em parte das ocorrências solicita inscrição ou atualização das preferências na mesma série recorrente `ACTIVE`
- **THEN** o sistema atualiza a assinatura existente sem duplicar vínculos nem criar eventos repetidos para ocorrências já sincronizadas, agendando apenas eventuais ocorrências futuras em aberto ainda sem vínculo

#### Scenario: Tentativa de inscrição em série cancelada é rejeitada
- **WHEN** um usuário tenta se inscrever em uma série recorrente cujo status é `CANCELLED`
- **THEN** o sistema rejeita a operação com erro claro em português informando que séries canceladas não aceitam novas inscrições no Google Calendar

#### Scenario: Isolamento multi-tenant e validação de conexão na inscrição de série
- **WHEN** um usuário tenta se inscrever em uma série recorrente pertencente a outra organização ou estando com conexão ausente/`REAUTH_REQUIRED`
- **THEN** o sistema rejeita a requisição com erro explícito (`404 Not Found` para série fora da organização ativa ou `GOOGLE_CALENDAR_REAUTH_REQUIRED` quando a conexão exigir reconexão) sem criar registros nem expor dados de outra organização

#### Scenario: Cancelamento de inscrição remove apenas eventos futuros em aberto
- **WHEN** um usuário inscrito em uma série recorrente aciona o cancelamento da sua inscrição no Google Calendar
- **THEN** o sistema remove a assinatura do usuário naquela série, exclui de forma best-effort no Google Calendar e nos vínculos locais apenas os eventos correspondentes às ocorrências futuras em aberto (`dueDate` igual ou posterior ao dia atual e status diferente de `PAID`), preserva intactos os eventos já quitados (`PAID` / `[PAGO]`) ou de vencimentos passados e informa claramente o resultado em português

### Requirement: Sincronização proativa e fallback manual de lembretes em séries recorrentes
O sistema SHALL manter os lembretes de usuários inscritos em séries recorrentes sincronizados proativamente e sem bloquear operações financeiras quando novas ocorrências forem materializadas ou quando o usuário interagir com a série/ocorrências, oferecendo ações manuais de sincronização apenas como fallback explícito em casos de pendência ou falha.

#### Scenario: Lazy Catch-up propaga lembretes para assinantes ativos sem bloquear leituras
- **WHEN** o processo interno de Lazy Catch-up materializa novas ocorrências para uma série recorrente contínua (`INDEFINITE` e `ACTIVE`) que possui usuários inscritos
- **THEN** o sistema cria os vínculos de lembrete para cada assinante usando as preferências da respectiva assinatura e dispara a sincronização com o Google Calendar de forma assíncrona e não-bloqueante, preservando a resposta da consulta financeira mesmo que a API externa falhe ou esteja lenta

#### Scenario: Interação com a listagem recupera proativamente ocorrências pendentes ou sem vínculo de assinaturas ativas
- **WHEN** um usuário com conexão `ACTIVE` consulta `/payables` ou `/receivables` contendo séries recorrentes nas quais está inscrito e existem ocorrências futuras em aberto ainda sem vínculo ou em status `PENDING`
- **THEN** o sistema dispara proativamente em segundo plano (com deduplicação e sem reenviar itens `FAILED` em loop contínuo) a sincronização dessas ocorrências pendentes, sem atrasar nem falhar a listagem financeira

#### Scenario: Estorno ou edição de ocorrência futura em série assinada mantém consistência do lembrete
- **WHEN** uma ocorrência futura pertencente a uma série recorrente é editada ou retorna para status em aberto após estorno de pagamento/recebimento
- **THEN** o sistema atualiza ou reativa o evento existente no Google Calendar e, caso algum assinante ativo da série ainda não possua vínculo para aquela ocorrência futura em aberto, garante a criação do lembrete de forma não-bloqueante

#### Scenario: Fallback manual na série e na ocorrência resolve falhas pontuais
- **WHEN** uma ou mais ocorrências futuras de uma série assinada estiverem em status `FAILED`, `PENDING` ou sem vínculo por erro externo anterior
- **THEN** a interface exibe a ação manual **"Sincronizar pendentes"** na série (além do reenvio individual na ocorrência expandida) e, ao acioná-la, o backend reprocessa apenas as ocorrências futuras em aberto pendentes ou com falha daquela série para o usuário autenticado, retornando o resumo atualizado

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
- **THEN** o diálogo informa explicitamente o nome da agenda gerenciada que será excluída junto com todos os eventos nela (futuros e histórico), o backend exclui a agenda dedicada no Google antes de revogar o `refresh_token`, remove todos os vínculos de lembretes, todas as assinaturas de séries recorrentes e a conexão local do usuário e informa sucesso claro em português

#### Scenario: Desconexão continua resiliente quando a exclusão remota da agenda falha ou o acesso já foi revogado
- **WHEN** um usuário aciona a desconexão e a exclusão remota da agenda no Google falha por acesso já revogado (`invalid_grant`/`401`) ou erro temporário da API externa
- **THEN** o sistema realiza limpeza best-effort quando aplicável, conclui integralmente a remoção dos vínculos, assinaturas de séries recorrentes e credenciais locais no PayTrack e exibe aviso claro em português informando que a desconexão local foi concluída mas a agenda pode precisar ser removida manualmente no Google Calendar

### Requirement: Validação ativa, auto-recuperação e consistência bilateral ao acessar `/integrations`
Ao acessar `/integrations` (ou acionar `"Verificar conexão"`), o sistema SHALL validar a conexão registrada contra a Google Calendar API sem impactar o status leve usado em Contas a Pagar e a Receber, tentando auto-recuperar credenciais, agenda, lembretes em aberto e assinaturas ativas de séries recorrentes de forma bilateral e exibindo feedback claro em português em caso de falha.

#### Scenario: Validação confirma conexão saudável sem ruído visual
- **WHEN** um usuário com conexão ativa e saudável acessa `/integrations`
- **THEN** o sistema exibe um indicador discreto durante a verificação, confirma na Google Calendar API que o token e a agenda dedicada estão válidos e exibe o status `"Conectado"` sem alertas de erro

#### Scenario: Renovação silenciosa de token e recuperação automática de `REAUTH_REQUIRED`
- **WHEN** o usuário acessa `/integrations` com `access_token` expirado ou invalidado no Google (retornando `401`), mas com `refresh_token` ainda válido (inclusive se o status local estava `REAUTH_REQUIRED`)
- **THEN** o sistema renova o `access_token` automaticamente via `refresh_token`, confirma acesso à agenda dedicada, atualiza a conexão para `ACTIVE` limpando `lastError`, reconcilia eventuais lembretes pendentes e assinaturas de recorrência e informa que a conexão foi validada e restaurada

#### Scenario: Falha de autorização durante validação avisa claramente o usuário
- **WHEN** o usuário acessa `/integrations` e a tentativa de renovação do token falha com `invalid_grant` ou autorização revogada
- **THEN** o sistema marca a conexão como `REAUTH_REQUIRED`, persiste uma mensagem clara em português em `lastError` e exibe na tela um alerta explícito explicando o ocorrido e oferecendo o botão `"Reconectar Google Calendar"`

#### Scenario: Indisponibilidade temporária do Google não corrompe conexão ativa
- **WHEN** o usuário acessa `/integrations` e a Google Calendar API falha por timeout, erro de rede, `429` ou `5xx`
- **THEN** o sistema NÃO altera uma conexão `ACTIVE` para `REAUTH_REQUIRED` e exibe na tela um aviso claro em português informando que não foi possível validar a conexão com o Google no momento, com ação `"Tentar validar novamente"`

#### Scenario: Agenda dedicada apagada manualmente no Google é recriada com ressincronização bilateral dos lembretes em aberto
- **WHEN** a validação em `/integrations` recebe `404` ou `410` ao consultar a agenda dedicada do usuário no Google
- **THEN** o sistema recria automaticamente a agenda no Google usando o `calendarName` persistido do usuário, atualiza o `calendarId`, recria na nova agenda os eventos de todas as parcelas em aberto (`PENDING` ou `PARTIAL`) vinculadas a esse usuário (inclusive ocorrências futuras em aberto de séries recorrentes assinadas), remove vínculos órfãos de parcelas já quitadas (`PAID`) sem recriar eventos passados e exibe aviso informativo em `/integrations` detalhando a recuperação

#### Scenario: Consistência bilateral reconcilia lembretes com falha, eventos em aberto removidos manualmente e renomeação feita no Google
- **WHEN** a validação em `/integrations` confirma a existência da agenda dedicada no Google e detecta: (a) nome da agenda alterado diretamente no Google, (b) lembretes locais em `PENDING`, `FAILED` ou `REAUTH_REQUIRED`, (c) eventos de parcelas em aberto (`PENDING`/`PARTIAL`) marcados como `SYNCED` que foram excluídos manualmente na agenda do Google, ou (d) ocorrências futuras em aberto de séries recorrentes assinadas pelo usuário ainda sem vínculo
- **THEN** o sistema sincroniza o novo `calendarName` no banco local, cria/reenvia/recria automaticamente os eventos das parcelas em aberto afetadas mantendo o isolamento multi-tenant de cada organização vinculada, limpa vínculos órfãos de parcelas `PAID` ausentes no Google e exibe resumo claro em `/integrations` sobre o que foi reconciliado (e eventuais falhas parciais)

### Requirement: Experiência compacta na criação de contas e diálogos adaptados ao mobile web
A seção de lembrete na criação de contas e os diálogos do fluxo do Google Calendar SHALL minimizar a carga visual mantendo os padrões do usuário em primeiro plano e SHALL respeitar a ergonomia mobile web (`fullScreen`, alvos táteis `>= 44px`, fonte `>= 16px` anti-zoom e navegação sem perda de contexto entre abas).

#### Scenario: Seção de lembrete compacta na criação de conta com personalização sob demanda
- **WHEN** um usuário com Google Calendar ativo ativa o lembrete ao criar uma Conta a Pagar ou Conta a Receber não recorrente
- **THEN** o formulário exibe o resumo conciso da configuração padrão em uma linha (ex.: `"Avisar 1 dia antes às 09:00"`) e uma ação discreta **"Alterar"**, expandindo os controles de horário e antecedências apenas quando o usuário solicitar ajuste para aquela conta

#### Scenario: Orientação discreta na criação de conta recorrente quando conectado ao Google Calendar
- **WHEN** um usuário com Google Calendar ativo seleciona o modo recorrente no formulário de criação de conta
- **THEN** o formulário NÃO exibe o interruptor de agendamento na criação e apresenta apenas uma orientação discreta informando que os lembretes no Google Calendar podem ser ativados na listagem após criar a recorrência

#### Scenario: Diálogos de agendamento e desconexão em tela cheia no mobile web
- **WHEN** um usuário em viewport mobile abre o diálogo de adicionar lembretes (individual ou em lote), o diálogo de inscrição/cancelamento de inscrição em série recorrente ou o diálogo de desconexão do Google Calendar
- **THEN** o diálogo abre em modo `fullScreen` sem cantos arredondados, com cabeçalho fixo contendo ação explícita de fechar (`X`), corpo rolável, campos com fonte mínima de `16px` e rodapé fixo com botões de altura mínima `44px` respeitando `env(safe-area-inset-bottom)`

#### Scenario: Navegação integrada para conectar ou reconectar no mobile web
- **WHEN** um usuário em viewport mobile toca em um link para conectar ou reconectar o Google Calendar a partir do formulário de conta ou do diálogo de agendamento/inscrição
- **THEN** a aplicação navega para `/integrations` na mesma aba (sem `target="_blank"`), preservando a continuidade do fluxo de autorização OAuth no navegador móvel
