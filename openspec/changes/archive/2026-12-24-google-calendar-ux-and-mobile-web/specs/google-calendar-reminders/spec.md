## MODIFIED Requirements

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
A interface web de contas a pagar e a receber SHALL exibir, diretamente na linha da conta (desktop) e no cabeçalho/card da conta (mobile web), o estado da integração com o Google Calendar do usuário logado sem exigir expandir as parcelas e sem depender exclusivamente de hover/tooltip em dispositivos móveis, prevenindo solicitações duplicadas e orientando a ação apropriada.

#### Scenario: Conta totalmente integrada exibe indicador visual e evita duplicação
- **WHEN** todas as parcelas futuras em aberto de uma conta já possuem lembrete `SYNCED` para o usuário logado
- **THEN** no desktop a linha exibe indicador discreto com tooltip resumindo as parcelas sincronizadas, no mobile web o card exibe etiqueta compacta legível sem depender de hover, e em ambos os casos não é oferecida ação duplicada de adicionar lembretes

#### Scenario: Conta com novas parcelas futuras sem lembrete indica integração parcial
- **WHEN** uma conta possui ao menos uma parcela sincronizada para o usuário logado e ao menos uma parcela futura em aberto ainda sem lembrete
- **THEN** a linha/card sinaliza integração parcial de forma visível e mantém disponível a ação para sincronizar apenas as parcelas futuras restantes (no menu `⋮` do card mobile ou na linha desktop)

#### Scenario: Conta com falha ou necessidade de reconexão destaca alerta no nível da conta
- **WHEN** qualquer parcela da conta possui vínculo do usuário logado em status `FAILED` ou `REAUTH_REQUIRED`
- **THEN** a linha/card exibe indicador visual de alerta com orientação clara em português e, no mobile web, oferece ação tocável com área mínima de `44px` para reenviar o lembrete na parcela ou navegar para `/integrations` para reconectar, sem depender de tooltip ou ícone reduzido

#### Scenario: Usuário `VIEWER` com Google Calendar conectado vê a ação de acompanhar a conta
- **WHEN** um usuário com papel `VIEWER` e Google Calendar ativo visualiza uma conta com parcelas futuras em aberto ainda não integradas em sua agenda
- **THEN** a listagem exibe a ação **"Adicionar ao Google Calendar"** na conta (no desktop e no mobile web) mesmo sem permissões de edição, baixa ou exclusão financeira

#### Scenario: Usuário com Google Calendar desconectado não sofre poluição visual
- **WHEN** um usuário sem conexão ativa no Google Calendar visualiza a listagem de contas
- **THEN** as linhas e cards das contas não exibem badges de erro ou ações quebradas de lembrete

## ADDED Requirements

### Requirement: Experiência compacta na criação de contas e diálogos adaptados ao mobile web
A seção de lembrete na criação de contas e os diálogos do fluxo do Google Calendar SHALL minimizar a carga visual mantendo os padrões do usuário em primeiro plano e SHALL respeitar a ergonomia mobile web (`fullScreen`, alvos táteis `>= 44px`, fonte `>= 16px` anti-zoom e navegação sem perda de contexto entre abas).

#### Scenario: Seção de lembrete compacta na criação de conta com personalização sob demanda
- **WHEN** um usuário com Google Calendar ativo ativa o lembrete ao criar uma Conta a Pagar ou Conta a Receber
- **THEN** o formulário exibe o resumo conciso da configuração padrão em uma linha (ex.: `"Avisar 1 dia antes às 09:00"`) e uma ação discreta **"Alterar"**, expandindo os controles de horário e antecedências apenas quando o usuário solicitar ajuste para aquela conta

#### Scenario: Diálogos de agendamento e desconexão em tela cheia no mobile web
- **WHEN** um usuário em viewport mobile abre o diálogo de adicionar lembretes (individual ou em lote) ou o diálogo de desconexão do Google Calendar
- **THEN** o diálogo abre em modo `fullScreen` sem cantos arredondados, com cabeçalho fixo contendo ação explícita de fechar (`X`), corpo rolável, campos com fonte mínima de `16px` e rodapé fixo com botões de altura mínima `44px` respeitando `env(safe-area-inset-bottom)`

#### Scenario: Navegação integrada para conectar ou reconectar no mobile web
- **WHEN** um usuário em viewport mobile toca em um link para conectar ou reconectar o Google Calendar a partir do formulário de conta ou do diálogo de agendamento
- **THEN** a aplicação navega para `/integrations` na mesma aba (sem `target="_blank"`), preservando a continuidade do fluxo de autorização OAuth no navegador móvel
