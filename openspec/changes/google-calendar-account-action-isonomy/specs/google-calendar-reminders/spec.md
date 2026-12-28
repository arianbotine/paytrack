## MODIFIED Requirements

### Requirement: Feedback visual de integração com Google Calendar no nível da conta
A interface web de contas SHALL exibir na linha (desktop) e no card (mobile web) o status do Google Calendar do usuário sem exigir expandir parcelas nem depender de hover, mantendo a ação sempre visível no menu `⋮` quando a integração estiver configurada no ambiente e esclarecendo o motivo quando indisponível ou ao exigir reconexão.

#### Scenario: Conta totalmente integrada exibe indicador visual e evita duplicação
- **WHEN** todas as parcelas futuras em aberto de uma conta já possuem lembrete `SYNCED` para o usuário logado
- **THEN** no desktop a linha exibe indicador discreto com tooltip resumindo as parcelas sincronizadas, no mobile web o card exibe etiqueta compacta legível sem depender de hover, e no menu `⋮` (desktop e mobile web) o item do Google Calendar permanece visível em estado desabilitado com texto secundário informando que todas as parcelas futuras já estão na agenda do usuário, evitando duplicação

#### Scenario: Conta com novas parcelas futuras sem lembrete indica integração parcial
- **WHEN** uma conta possui ao menos uma parcela sincronizada para o usuário logado e ao menos uma parcela futura em aberto ainda sem lembrete
- **THEN** a linha/card sinaliza integração parcial de forma visível e mantém disponível no menu `⋮` a ação para sincronizar apenas as parcelas futuras restantes, com texto secundário resumindo quantas parcelas já estão na agenda e quantas futuras estão elegíveis

#### Scenario: Conta inelegível mantém opção no menu explicando o motivo
- **WHEN** o usuário com Google Calendar ativo abre o menu `⋮` de uma conta sem parcelas futuras em aberto elegíveis (todas quitadas, todas vencidas ou combinação de quitadas e vencidas)
- **THEN** o menu exibe o item **"Adicionar ao Google Calendar"** em estado desabilitado com texto secundário claro em português (ex.: `"Todas as parcelas já estão quitadas"`, `"Apenas parcelas a vencer podem ser adicionadas"` ou resumo combinando quitadas e vencidas), sem depender de hover ou tooltip no desktop ou no mobile web

#### Scenario: Conta com falha ou necessidade de reconexão destaca alerta no nível da conta
- **WHEN** qualquer parcela da conta possui vínculo do usuário logado em status `FAILED` ou `REAUTH_REQUIRED` ou a conexão está em `REAUTH_REQUIRED`
- **THEN** a linha/card exibe indicador visual de alerta quando houver vínculo afetado e o menu `⋮` exibe orientação clara em português: reenviar/sincronizar quando houver falha com parcelas elegíveis ou **"Reconectar Google Calendar"** levando para `/integrations` (na mesma aba) quando a conexão exigir reconexão

#### Scenario: Usuário `VIEWER` com Google Calendar conectado vê a ação de acompanhar a conta
- **WHEN** um usuário com papel `VIEWER` e Google Calendar ativo visualiza uma conta com parcelas futuras em aberto ainda não integradas em sua agenda
- **THEN** a listagem exibe a ação **"Adicionar ao Google Calendar"** na conta (no desktop e no mobile web) mesmo sem permissões de edição, baixa ou exclusão financeira

#### Scenario: Usuário com Google Calendar desconectado não sofre poluição visual
- **WHEN** um usuário sem conexão ativa no Google Calendar (`DISCONNECTED`, com integração configurada no ambiente) visualiza a listagem de contas
- **THEN** as linhas e cards das contas não exibem badges de erro ou ações quebradas de lembrete, mas o menu `⋮` exibe o item ativo **"Conectar Google Calendar"** com texto secundário orientando a conectar a conta e navegando para `/integrations`

#### Scenario: Série recorrente cancelada ou sem conexão ativa mantém isonomia no menu de ações
- **WHEN** a integração do Google Calendar está configurada no ambiente e o usuário abre o menu `⋮` de uma série recorrente `CANCELLED` (sem inscrição ativa) ou estando com conexão `DISCONNECTED` ou `REAUTH_REQUIRED`
- **THEN** o menu da série mantém o item do Google Calendar visível em português: desabilitado com explicação `"Séries canceladas não aceitam novos lembretes"` para séries canceladas, ou como ação ativa **"Conectar Google Calendar"** / **"Reconectar Google Calendar"** navegando para `/integrations` quando a conexão não estiver ativa

#### Scenario: Integração desabilitada no ambiente omite completamente opções do Google Calendar
- **WHEN** a integração do Google Calendar não está configurada no ambiente (`configured: false`)
- **THEN** as listagens, badges e menus `⋮` de contas e séries recorrentes não exibem nenhum item ou indicador relacionado ao Google Calendar
