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
- **THEN** o diálogo informa explicitamente o nome da agenda gerenciada que será excluída junto com todos os eventos nela (futuros e histórico), o backend exclui a agenda dedicada no Google antes de revogar o `refresh_token`, remove todos os vínculos de lembretes, todas as assinaturas de séries recorrentes e a conexão local do usuário e informa sucesso claro em português

#### Scenario: Desconexão continua resiliente quando a exclusão remota da agenda falha ou o acesso já foi revogado
- **WHEN** um usuário aciona a desconexão e a exclusão remota da agenda no Google falha por acesso já revogado (`invalid_grant`/`401`) ou erro temporário da API externa
- **THEN** o sistema realiza limpeza best-effort quando aplicável, conclui integralmente a remoção dos vínculos, assinaturas de séries recorrentes e credenciais locais no PayTrack e exibe aviso claro em português informando que a desconexão local foi concluída mas a agenda pode precisar ser removida manualmente no Google Calendar

### Requirement: Gestão pessoal de preferências padrão de lembretes em `/integrations`
O sistema SHALL disponibilizar a página pessoal `/integrations` sob o título **"Lembretes no Google Calendar"** e acesso pelo menu lateral (sidebar desktop e drawer **`Mais`** no mobile web) além do menu do perfil, usando rótulo amigável **"Google Calendar"**, permitindo visualizar o status (`DISCONNECTED`, `ACTIVE` ou `REAUTH_REQUIRED`), reconectar quando necessário e configurar preferências de lembrete com linguagem humana (horário, fuso amigável, 1 a 5 antecedências, canal visual e ativação automática).

#### Scenario: Acesso facilitado pelo menu lateral e menu Mais no mobile web
- **WHEN** qualquer usuário autenticado (em desktop ou mobile web) abre o menu lateral ou toca em **`Mais`** na barra inferior mobile
- **THEN** o menu exibe o item **"Google Calendar"** que navega diretamente para `/integrations`, exibindo indicador visual discreto caso a conexão esteja em `REAUTH_REQUIRED`

#### Scenario: Visualização clara de privacidade antes da primeira conexão
- **WHEN** um usuário sem conexão ativa acessa `/integrations`
- **THEN** a página exibe um preview visual conciso de como o lembrete aparece no Google Calendar, explica que o PayTrack cria uma agenda separada sem ler compromissos pessoais, oferece a ação primária **"Conectar com Google"** pronta para 1 clique e mantém a personalização prévia do nome da agenda recolhida sob ação discreta

#### Scenario: Exibição clara da agenda gerenciada enquanto conectado
- **WHEN** um usuário conectado acessa `/integrations`
- **THEN** o card da integração destaca claramente a conta Google conectada e o nome exato da agenda dedicada atualmente gerenciada pelo PayTrack

#### Scenario: Preferências em camadas com linguagem humana para usuário não técnico
- **WHEN** um usuário conectado acessa `/integrations`
- **THEN** a interface exibe em destaque o status tranquilo da conexão, o interruptor de ativação automática ao criar contas, o horário padrão, um seletor visual tocável para o canal de alerta (**"Notificação"**, **"E-mail"** ou **"Ambos"**, sem o termo `"popup"`) e os chips de antecedência, mantendo nome da agenda, fuso horário em rótulos amigáveis (ex.: `"Horário de Brasília (SP, RJ, MG, Sul, NE)"`), verificação manual e desconexão dentro de uma seção recolhível **"Opções avançadas"**

#### Scenario: Atualização de preferências padrão de lembrete
- **WHEN** um usuário conectado altera o horário padrão (por exemplo para `10:00`), define duas antecedências padrão (`1 dia antes` e `1 hora antes`), escolhe o canal `Ambos` e salva
- **THEN** o sistema valida os limites da Google Calendar API (1 a 5 overrides, `0` a `40320` minutos, formato `HH:mm` e fuso IANA válido), persiste as preferências e passa a usá-las como valores iniciais nas próximas criações de contas

#### Scenario: Indicação de reconexão necessária após revogação ou expiração do refresh token
- **WHEN** a Google Calendar API retorna `invalid_grant` ao renovar o token de acesso do usuário ou o callback OAuth retorna falha
- **THEN** o sistema marca a conexão como `REAUTH_REQUIRED` quando aplicável, exibe aviso claro em português sem termos técnicos internos de OAuth (como `"permissão offline"` ou `"state inválido"`) com ação **"Reconectar com Google"** e preserva as preferências e vínculos de parcelas existentes para retomada após reconexão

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
- **WHEN** o titular de lembretes em aberto (`status != PAID`) em uma conta adiciona novas parcelas não vencidas via fluxo de acréscimo de parcelas
- **THEN** o sistema cria automaticamente eventos correspondentes para as novas parcelas não vencidas usando a configuração de lembrete já associada à conta

#### Scenario: Adição de novas parcelas propaga lembrete para todos os seguidores ativos da conta
- **WHEN** novas parcelas são acrescentadas a uma conta existente na qual outros membros da organização também possuem ao menos um vínculo de lembrete em aberto (`status != PAID`)
- **THEN** o sistema cria automaticamente eventos correspondentes apenas para as novas parcelas não vencidas na agenda de cada usuário seguidor ativo, utilizando a configuração de lembrete mais recente associada àquela conta por cada usuário

#### Scenario: Adição de novas parcelas não reativa lembretes para usuário que removeu seus eventos futuros
- **WHEN** um usuário removeu seus lembretes futuros em aberto de uma conta (mantendo apenas eventuais vínculos históricos de parcelas já `PAID`) e novas parcelas são acrescentadas à conta
- **THEN** o sistema não cria novos eventos no Google Calendar para esse usuário automaticamente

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
O sistema SHALL permitir que qualquer usuário autenticado da organização ativa com conexão ativa ao Google Calendar selecione múltiplas contas a pagar ou a receber — na tabela desktop e nos cards da aplicação web no celular — e adicione lembretes em lote, processando cada conta de forma isolada e resiliente para que sucessos prossigam normalmente e falhas sejam sinalizadas individualmente com opção de nova tentativa.

#### Scenario: Seleção múltipla permite adicionar lembretes em lote na barra flutuante
- **WHEN** um usuário com Google Calendar ativo (incluindo `VIEWER`) seleciona múltiplas contas na tabela desktop de contas a pagar ou a receber
- **THEN** a barra flutuante de seleção em lote exibe a ação **"Adicionar ao Google Calendar"** (junto à baixa em lote quando o usuário possuir permissão de pagamento, ou como ação principal para `VIEWER`), abrindo o diálogo pré-preenchido com o resumo consolidado das contas e parcelas futuras elegíveis

#### Scenario: Modo de seleção em lote nos cards mobile web respeitando a barra inferior
- **WHEN** um usuário com Google Calendar ativo acessa Contas a Pagar ou Contas a Receber pelo celular (viewport mobile), ativa o modo de seleção múltipla e marca uma ou mais contas
- **THEN** cada card elegível exibe caixa de seleção tátil sem poluir o estado padrão de leitura, a barra flutuante de lote aparece posicionada acima da `BottomNavigation` (respeitando `env(safe-area-inset-bottom)`) com botões de altura mínima `44px`, e acionar a adição ao Google Calendar abre o diálogo em modo tela cheia mobile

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
A interface web de contas SHALL exibir na linha (desktop) e no card (mobile web) o status do Google Calendar do usuário sem exigir expandir parcelas nem depender de hover, mantendo as ações relevantes sempre visíveis no menu `⋮` quando a integração estiver configurada no ambiente, permitindo adicionar e remover lembretes futuros livremente e esclarecendo o motivo quando indisponível ou ao exigir reconexão.

#### Scenario: Conta totalmente integrada exibe indicador visual e evita duplicação
- **WHEN** todas as parcelas futuras em aberto de uma conta já possuem lembrete `SYNCED` para o usuário logado
- **THEN** no desktop a linha exibe indicador discreto com tooltip resumindo as parcelas sincronizadas, no mobile web o card exibe etiqueta compacta legível sem depender de hover, e no menu `⋮` (desktop e mobile web) a interface evita nova adição duplicada oferecendo a ação ativa **"Remover do Google Calendar"** com texto secundário informando quantos lembretes futuros serão removidos

#### Scenario: Conta com novas parcelas futuras sem lembrete indica integração parcial
- **WHEN** uma conta possui ao menos uma parcela futura em aberto sincronizada para o usuário logado e ao menos uma parcela futura em aberto ainda sem lembrete
- **THEN** a linha/card sinaliza integração parcial de forma visível e o menu `⋮` mantém disponíveis tanto a ação **"Sincronizar parcelas restantes"** (com texto secundário resumindo quantas parcelas já estão na agenda e quantas futuras estão elegíveis) quanto a ação **"Remover do Google Calendar"** para remover os lembretes futuros já vinculados

#### Scenario: Conta apenas com histórico pago ou vencido sem futuros removíveis libera adição ou indica inelegibilidade
- **WHEN** uma conta possui vínculos históricos preservados (parcelas `PAID` ou vencidas), mas nenhum lembrete futuro em aberto vinculado para o usuário logado
- **THEN** a interface não oferece **"Remover do Google Calendar"**; se houver parcelas futuras em aberto elegíveis, oferece **"Adicionar ao Google Calendar"** normalmente, e se não houver parcelas futuras elegíveis, mantém o item desabilitado explicando o motivo

#### Scenario: Conta inelegível mantém opção no menu explicando o motivo
- **WHEN** o usuário com Google Calendar ativo abre o menu `⋮` de uma conta sem parcelas futuras em aberto elegíveis e sem lembretes futuros em aberto vinculados (todas quitadas, todas vencidas ou combinação de quitadas e vencidas)
- **THEN** o menu exibe o item **"Adicionar ao Google Calendar"** em estado desabilitado com texto secundário claro em português (ex.: `"Todas as parcelas já estão quitadas"`, `"Apenas parcelas a vencer podem ser adicionadas"` ou resumo combinando quitadas e vencidas), sem depender de hover ou tooltip no desktop ou no mobile web

#### Scenario: Conta com falha ou necessidade de reconexão destaca alerta no nível da conta
- **WHEN** qualquer parcela da conta possui vínculo do usuário logado em status `FAILED` ou `REAUTH_REQUIRED` ou a conexão está em `REAUTH_REQUIRED`
- **THEN** a linha/card exibe indicador visual de alerta quando houver vínculo afetado, o menu `⋮` exibe orientação clara em português (reenviar/sincronizar quando houver falha com parcelas elegíveis ou **"Reconectar Google Calendar"** levando para `/integrations` na mesma aba quando a conexão exigir reconexão) e, havendo lembretes futuros em aberto vinculados, também oferece **"Remover do Google Calendar"** para limpeza

#### Scenario: Usuário `VIEWER` com Google Calendar conectado vê a ação de acompanhar a conta
- **WHEN** um usuário com papel `VIEWER` e Google Calendar ativo visualiza uma conta com parcelas futuras em aberto ainda não integradas ou já integradas em sua agenda
- **THEN** a listagem exibe a ação **"Adicionar ao Google Calendar"** quando elegível e **"Remover do Google Calendar"** quando houver lembretes futuros em aberto vinculados (no desktop e no mobile web), mesmo sem permissões de edição, baixa ou exclusão financeira

#### Scenario: Usuário com Google Calendar desconectado não sofre poluição visual
- **WHEN** um usuário sem conexão ativa no Google Calendar (`DISCONNECTED`, com integração configurada no ambiente) visualiza a listagem de contas
- **THEN** as linhas e cards das contas não exibem badges de erro ou ações quebradas de lembrete, mas o menu `⋮` exibe o item ativo **"Conectar Google Calendar"** com texto secundário orientando a conectar a conta e navegando para `/integrations`

#### Scenario: Série recorrente cancelada ou sem conexão ativa mantém isonomia no menu de ações
- **WHEN** a integração do Google Calendar está configurada no ambiente e o usuário abre o menu `⋮` de uma série recorrente `CANCELLED` (sem inscrição ativa) ou estando com conexão `DISCONNECTED` ou `REAUTH_REQUIRED`
- **THEN** o menu da série mantém o item do Google Calendar visível em português: desabilitado com explicação `"Séries canceladas não aceitam novos lembretes"` para séries canceladas, ou como ação ativa **"Conectar Google Calendar"** / **"Reconectar Google Calendar"** navegando para `/integrations` quando a conexão não estiver ativa

#### Scenario: Integração desabilitada no ambiente omite completamente opções do Google Calendar
- **WHEN** a integração do Google Calendar não está configurada no ambiente (`configured: false`)
- **THEN** as listagens, badges e menus `⋮` de contas e séries recorrentes não exibem nenhum item ou indicador relacionado ao Google Calendar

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

### Requirement: Etiqueta visual de cor da agenda do Google Calendar
O sistema SHALL permitir que o usuário conectado configure manualmente uma cor da paleta de 24 cores de agenda do Google Calendar (ou mantenha o padrão do sistema) como etiqueta visual no PayTrack — sem alterar escopos OAuth (`calendar.app.created`) nem acessar cores na Google Calendar API — persistindo a preferência na conexão pessoal e refletindo-a nos indicadores e fluxos web (desktop e mobile web).

#### Scenario: Seleção da etiqueta visual de cor em `/integrations` com paleta de 24 cores e microcopy transparente
- **WHEN** um usuário conectado ao Google Calendar acessa `/integrations` (em desktop ou mobile web) e abre o seletor de cor no bloco de identidade da agenda
- **THEN** a interface exibe de forma inline/expansível (sem modal bloqueante) a grade das 24 cores oficiais de agenda do Google Calendar com rótulos acessíveis em português, a opção **"Padrão do sistema"** (sem cor personalizada), uma explicação clara de que a cor é apenas visual no PayTrack para espelhar a cor usada no Google Calendar (não alterando a agenda no Google) e uma prévia ao vivo dos indicadores desktop e mobile

#### Scenario: Persistência da cor escolhida sem chamadas à Google Calendar API
- **WHEN** o usuário conectado seleciona uma das 24 cores válidas da paleta (por exemplo, `#8E24AA` — Uva) ou restaura para o padrão (`null`) e salva as preferências em `/integrations`
- **THEN** o backend valida o valor contra a paleta canônica de 24 cores (normalizando hex maiúsculo ou aceitando `null`), persiste `calendarColor` em `UserGoogleCalendarConnection` sem realizar chamadas à Google Calendar API, retorna `calendarColor` no status da integração e atualiza imediatamente o cache no frontend web (desktop e mobile web)

#### Scenario: Rejeição de cor fora da paleta canônica do Google Calendar
- **WHEN** uma requisição de atualização de preferências envia um valor de `calendarColor` que não é `null` nem pertence às 24 cores válidas da paleta do Google Calendar
- **THEN** o backend rejeita a requisição com erro `400 Bad Request` e mensagem explicativa em português sem alterar a conexão persistida

#### Scenario: Identidade visual refletida nos indicadores de contas e parcelas sincronizadas preservando contraste e alertas
- **WHEN** o usuário possui `calendarColor` configurada e visualiza Contas a Pagar ou Contas a Receber (na tabela desktop, cards mobile web ou parcelas expandidas/recorrências)
- **THEN** os indicadores de contas e parcelas em estados saudáveis (`SYNCED` e integração parcial) exibem marcador visual sólido com a cor escolhida em recipiente de alto contraste (WCAG AA) e tooltip informando o nome da agenda configurada, enquanto estados de erro ou reconexão (`FAILED` e `REAUTH_REQUIRED`) mantêm intacta a semântica visual de alerta (vermelho e âmbar) sem serem mascarados pela cor da agenda

#### Scenario: Identidade visual refletida nos fluxos de criação e adesão a lembretes
- **WHEN** o usuário com `calendarColor` configurada interage com a seção de lembrete na criação de conta ou abre o diálogo de adicionar lembretes (individual, em lote ou inscrição em série recorrente)
- **THEN** a referência à agenda de destino exibe o marcador colorido ao lado do nome da agenda, reforçando a associação visual entre os eventos no Google Calendar e as contas no PayTrack

#### Scenario: Comportamento padrão preservado quando nenhuma cor personalizada está definida
- **WHEN** o usuário conectado não escolheu uma cor personalizada (`calendarColor: null`) ou restaurou para **"Padrão do sistema"**
- **THEN** todos os indicadores e fluxos do Google Calendar na aplicação web mantêm o comportamento visual padrão existente sem regressões

#### Scenario: Ergonomia mobile web no seletor da paleta
- **WHEN** um usuário conectado acessa `/integrations` em viewport mobile e abre o seletor de cor da agenda
- **THEN** os botões da paleta respeitam alvo tátil mínimo adequado (`>= 44px`), a grade se adapta sem overflow horizontal e a prévia ao vivo permanece legível antes de salvar as alterações

### Requirement: Remoção livre de lembretes no Google Calendar para contas únicas e parceladas
O sistema SHALL permitir que qualquer usuário autenticado da organização ativa (`OWNER`, `ADMIN`, `ACCOUNTANT` ou `VIEWER`) remova os lembretes do Google Calendar das parcelas futuras em aberto (`dueDate >= hoje` e `status != PAID`) de uma conta única ou parcelada, preservando eventos pagos ou passados e permitindo adicionar lembretes novamente quando quiser.

#### Scenario: Remoção de lembretes futuros em aberto em conta parcelada preserva histórico pago e passado
- **WHEN** um usuário autenticado da organização ativa (incluindo `VIEWER`) solicita a remoção dos lembretes no Google Calendar de uma conta parcelada que possui 1 parcela quitada (`PAID`), 1 parcela vencida em aberto e 2 parcelas futuras em aberto (`dueDate >= hoje` e `status != PAID`) com lembretes vinculados para esse usuário
- **THEN** o sistema remove os vínculos locais e exclui de forma best-effort no Google Calendar apenas os 2 eventos das parcelas futuras em aberto, preserva intactos os eventos e vínculos das parcelas quitadas e vencidas, não afeta vínculos de outros membros da organização e retorna a contagem exata de lembretes futuros removidos

#### Scenario: Remoção em conta única futura desvincula evento e libera re-adição imediata
- **WHEN** um usuário remove o lembrete de uma conta única com vencimento hoje ou futuro e em seguida solicita adicionar novamente o lembrete no Google Calendar para a mesma conta (com os mesmos ou novos parâmetros de horário, antecedências e canal)
- **THEN** a remoção exclui o evento futuro e o vínculo local, a conta retorna imediatamente ao estado disponível para adição e a nova adição cria o evento normalmente sem duplicatas

#### Scenario: Remoção é idempotente quando não há lembretes futuros em aberto vinculados
- **WHEN** um usuário solicita a remoção de lembretes de uma conta pertencente à organização ativa que não possui vínculos futuros em aberto para esse usuário
- **THEN** o sistema conclui a operação sem erro retornando contagem `0` de lembretes removidos e sem alterar eventos de outros usuários ou parcelas históricas

#### Scenario: Remoção permanece resiliente quando a conexão exige reconexão ou a API externa falha
- **WHEN** um usuário solicita a remoção dos lembretes de uma conta estando com conexão `REAUTH_REQUIRED`, com vínculo em `FAILED`, ou ocorrendo erro temporário/exclusão manual prévia na Google Calendar API
- **THEN** o sistema conclui integralmente a remoção dos vínculos locais futuros em aberto para esse usuário, tenta a exclusão remota em modo best-effort quando possível e libera a conta no PayTrack sem bloquear o usuário

#### Scenario: Isolamento multi-tenant na remoção de lembretes por conta
- **WHEN** um usuário tenta remover lembretes de uma conta inexistente ou pertencente a outra organização diferente da organização ativa no token
- **THEN** o sistema rejeita a requisição com `404 Not Found` sem remover vínculos nem expor dados de outra organização

#### Scenario: Confirmação clara na interface web desktop e mobile antes de remover
- **WHEN** o usuário aciona **"Remover do Google Calendar"** em uma conta única ou parcelada na interface web (desktop ou mobile web)
- **THEN** a aplicação exibe diálogo de confirmação informando o nome da contraparte, quantos lembretes futuros em aberto serão removidos, que eventos já pagos ou passados permanecem no histórico e que é possível adicionar lembretes novamente quando desejar; ao confirmar, executa a remoção, atualiza imediatamente o indicador da conta e exibe feedback claro em português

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
