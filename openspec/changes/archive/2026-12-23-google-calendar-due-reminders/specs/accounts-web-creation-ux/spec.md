# Spec Delta

## ADDED Requirements

### Requirement: Lembrete opcional no Google Calendar integrado ao formulário web de criação
O formulário web de criação de Contas a Pagar e Contas a Receber SHALL oferecer uma seção inline compacta para solicitar lembrete de vencimento no Google Calendar, posicionada após vencimento/parcelamento sem abrir modais adicionais nem quebrar a fixação do cabeçalho e da barra de ações, respeitando o estado de conexão do usuário, a baixa imediata, a proteção de rascunho (`isDirty`) e os critérios de acessibilidade WCAG 2.1 AA.

#### Scenario: Usuário conectado ativa e personaliza lembrete inline na criação
- **WHEN** um usuário com Google Calendar conectado (`ACTIVE`) abre o formulário de criação de conta
- **THEN** o formulário exibe um controle `Switch` compacto `"Lembrete no Google Calendar"` (iniciando conforme a preferência `autoEnableOnCreate` do usuário); quando ativado, expande inline um seletor de antecedência pré-preenchido com as preferências padrão do usuário (com presets rápidos e opção personalizada até 5 lembretes) e uma legenda tabular indicando quantos eventos serão criados na agenda `"PayTrack — Vencimentos"` e em qual horário

#### Scenario: Usuário desconectado não sofre bloqueio e mantém o rascunho ao conectar
- **WHEN** um usuário sem conexão ativa com o Google Calendar abre o formulário de criação de conta
- **THEN** o formulário exibe uma linha discreta informando a opção de lembrete com link `"Conectar Google Calendar"` que abre `/integrations` em nova aba sem fechar o diálogo nem perder o rascunho preenchido, e ao retornar à aba do formulário o status da conexão é revalidado automaticamente

#### Scenario: Usuário com token expirado recebe aviso discreto sem bloquear o lançamento
- **WHEN** um usuário cuja conexão está em `REAUTH_REQUIRED` abre o formulário de criação de conta
- **THEN** o formulário exibe aviso inline discreto em semântica `warning` com link `"Reconectar"` em nova aba e mantém a criação da conta totalmente funcional sem bloqueio

#### Scenario: Baixa imediata integral desabilita lembrete com explicação clara
- **WHEN** o usuário ativa a baixa inline na criação e seleciona todas as parcelas da conta como já pagas/recebidas
- **THEN** o controle de lembrete no Google Calendar fica desabilitado com legenda explicativa `"Parcelas já quitadas não geram lembrete"` e nenhum lembrete é enviado no payload de criação

#### Scenario: Falha ao criar lembrete mantém formulário aberto com erro explícito e opção de desmarcar
- **WHEN** o usuário tenta criar uma conta com o lembrete marcado e o backend retorna falha de agendamento ou reconexão necessária no Google Calendar
- **THEN** a conta não é criada, o diálogo permanece aberto preservando todos os campos preenchidos, um alerta inline explícito na seção de lembrete explica o motivo da falha deixando claro que a conta não foi salva, e oferece ação direta para desmarcar o lembrete e prosseguir sem ele (além de link `"Reconectar"` em nova aba quando o token estiver expirado)

#### Scenario: Continuidade no fluxo "Criar e nova"
- **WHEN** o usuário cria uma conta com lembrete habilitado via `"Criar"` ou `"Criar e nova"` com sucesso
- **THEN** a alteração do controle de lembrete participa do estado `isDirty` e o fluxo `"Criar e nova"` limpa o formulário restaurando o estado padrão do lembrete conforme a preferência do usuário
