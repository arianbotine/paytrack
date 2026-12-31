## ADDED Requirements

### Requirement: Experiência contextual do Google Calendar condicionada à conexão do usuário

A central de notificações de vencimento SHALL exibir elementos, filtros e ações do Google Calendar somente quando o usuário autenticado possuir conexão com a integração, omitindo completamente qualquer função ou indicador de agenda quando não houver conexão ativa.

#### Scenario: Omissão total quando o Google Calendar não está conectado ou não está configurado
- **WHEN** um usuário sem conexão ativa no Google Calendar (`DISCONNECTED`) ou em ambiente sem integração configurada (`configured: false`) abre a central de notificações de vencimento
- **THEN** a central NÃO exibe faixa de sincronização, filtros de agenda, badges de status de agenda nem botões desabilitados ou avisos promocionais do Google Calendar, preservando integralmente a experiência padrão de triagem financeira

#### Scenario: Aviso discreto de reconexão sem ações de sincronização quando a conexão exige reautenticação
- **WHEN** um usuário cuja conexão pessoal do Google Calendar está em status `REAUTH_REQUIRED` abre a central de notificações de vencimento
- **THEN** a central oculta as ações de sincronização individual e em lote e exibe apenas uma faixa discreta informando que o Google Calendar precisa ser reconectado, com ação direta navegando para `/integrations` na mesma aba

### Requirement: Transparência de sincronização e filtro rápido na central de notificações

Quando o usuário autenticado possuir conexão `ACTIVE` com o Google Calendar e houver alertas ativos, a central SHALL exibir uma faixa contextual compacta com a identidade da agenda dedicada, resumo transparente de alertas sincronizados, pendentes elegíveis e vencidos, filtro rápido (`Todos` / `Pendentes`) e ação de sincronização em lote coerente com os filtros ativos.

#### Scenario: Exibição do resumo de sincronização e identidade da agenda na central
- **WHEN** um usuário com Google Calendar `ACTIVE` abre a central contendo alertas já sincronizados, alertas futuros sem vínculo e alertas vencidos
- **THEN** a faixa contextual exibe o nome da agenda dedicada com seu indicador visual de cor (quando definido), apresenta as contagens transparentes de alertas já na agenda, pendentes elegíveis e vencidos, e permite filtrar rapidamente a lista para visualizar apenas os alertas pendentes de sincronização

#### Scenario: Ação em lote respeita os filtros de tipo e busca ativos na central
- **WHEN** o usuário filtra a central por `A pagar` ou aplica uma busca textual e aciona a ação de sincronização em lote na faixa contextual
- **THEN** o contador do botão e a revisão em lote consideram exclusivamente as contas elegíveis correspondentes aos alertas atualmente visíveis pelo filtro ativo

#### Scenario: Transparência individual nos cards conforme estado de elegibilidade e sincronização
- **WHEN** um usuário com Google Calendar `ACTIVE` visualiza os cards de alerta na central (desktop ou mobile web)
- **THEN** cards já sincronizados (`SYNCED`) exibem o indicador visual `Na agenda` sem ação duplicada de adição; cards com vínculo em falha (`FAILED`) exibem alerta de erro e ação direta `Reenviar`; cards futuros ou com vencimento hoje (`daysUntilDue >= 0`) sem vínculo exibem ação secundária `+ Agenda`; e cards vencidos (`daysUntilDue < 0`) sem vínculo não exibem ação de adição

#### Scenario: Ergonomia e hierarquia de ações para operadores e usuários `VIEWER`
- **WHEN** um usuário com papel `VIEWER` e Google Calendar `ACTIVE` visualiza um card futuro elegível na central
- **THEN** a ação `+ Agenda` é exibida de forma acessível ao lado de `Ver conta` (com altura mínima de `44px` no mobile web), enquanto para perfis operadores a ação financeira primária (`Pagar` / `Receber`) mantém a prioridade visual sobre `+ Agenda`

### Requirement: Sincronização individual de baixo esforço e revisão transparente em lote na central

A central de notificações SHALL permitir sincronizar contas ainda não vinculadas com o Google Calendar de forma individual ou em lote, garantindo clareza prévia sobre exatamente quais contas e quantas parcelas futuras serão agendadas, quais itens serão ignorados e qual configuração de aviso será aplicada.

#### Scenario: Sincronização individual em um clique para conta com única parcela futura elegível
- **WHEN** o usuário com Google Calendar `ACTIVE` aciona `+ Agenda` em um card cuja conta possui exatamente 1 parcela futura em aberto elegível sem vínculo
- **THEN** a central dispara imediatamente o agendamento usando as preferências padrão do usuário sem abrir diálogo bloqueante, exibe feedback de carregamento no botão, atualiza o card para o indicador `Na agenda` ao concluir e apresenta confirmação em português informando a agenda e o padrão de aviso aplicado

#### Scenario: Revisão explícita antes de sincronizar conta com múltiplas parcelas futuras elegíveis
- **WHEN** o usuário com Google Calendar `ACTIVE` aciona `+ Agenda` em um card cuja conta possui mais de 1 parcela futura em aberto elegível sem vínculo (por exemplo, `Parc. 3/12` com mais 9 parcelas futuras)
- **THEN** a central abre a revisão compacta destacando exatamente quantas parcelas futuras da conta serão criadas na agenda antes da confirmação, exibindo o resumo das preferências padrão recolhido sob `"Alterar aviso"`

#### Scenario: Revisão em lote deduplicada por conta com seleção granular e resumo de ignorados
- **WHEN** o usuário aciona a ação em lote na faixa contextual da central (incluindo alertas mistos de `A pagar` e `A receber` ou múltiplos alertas da mesma conta na janela)
- **THEN** a revisão em lote abre em modal compacto no desktop ou em modo `fullScreen` com respeito a `env(safe-area-inset-bottom)` no mobile web, agrupa e deduplica os alertas por conta exibindo claramente eventuais parcelas futuras adicionais, permite desmarcar contas individuais antes de confirmar, informa quantos alertas foram ignorados automaticamente (já sincronizados ou vencidos) e mantém as preferências de horário, canal e antecedências recolhidas por padrão sob `"Alterar aviso"`

#### Scenario: Processamento resiliente em lote com reenvio direcionado sem perder o contexto da central
- **WHEN** o usuário confirma uma sincronização em lote a partir da central e parte das contas sincroniza com sucesso enquanto outra parte falha por erro externo
- **THEN** as contas bem-sucedidas são persistidas e atualizadas imediatamente na central sem fechar o painel lateral nem perder os filtros ativos, e a revisão exibe apenas as contas com falha acompanhadas do motivo em português e da ação `"Tentar novamente"` restrita às contas que falharam
