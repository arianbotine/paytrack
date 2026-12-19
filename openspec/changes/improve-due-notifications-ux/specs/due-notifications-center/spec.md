# due-notifications-center Specification

## Purpose

Define a experiência operacional da central de notificações de vencimento na aplicação web (desktop e navegador mobile), garantindo clareza financeira, triagem rápida, continuidade em baixas sequenciais, fidelidade do estado dos compromissos e acessibilidade nos temas claro e escuro.

## ADDED Requirements

### Requirement: Superfície operacional responsiva para desktop e navegador mobile

A central de notificações de vencimento SHALL apresentar-se em uma superfície adaptada ao dispositivo: um painel lateral de altura total em viewports desktop e um painel inferior/tela cheia em viewports mobile, mantendo cabeçalho fixo com título, controles de atualização e fechamento, área de rolagem independente e respeito às áreas seguras (`safe-area`) no mobile.

#### Scenario: Abertura da central no desktop mantendo contexto para baixas em sequência
- **WHEN** o usuário abre a central de notificações em viewport desktop e inicia a baixa de uma parcela pelo atalho do card
- **THEN** o diálogo de registro rápido de pagamento/recebimento abre sobre a central sem fechar o painel lateral nem perder a posição de rolagem e os filtros ativos, permitindo registrar múltiplas contas em sequência

#### Scenario: Abertura da central no navegador mobile
- **WHEN** o usuário toca no ícone de notificações em viewport mobile (largura inferior a 900px)
- **THEN** a central abre como painel dedicado ocupando a largura total da tela, sem overflow horizontal, com botões de ação de altura mínima de `44px`, cabeçalho fixo com ação explícita de fechar e espaçamento inferior respeitando `env(safe-area-inset-bottom)`

### Requirement: Agrupamento temporal explícito, resumo financeiro e filtros de triagem

A central SHALL organizar os alertas em três grupos temporais com contagem e subtotal monetário próprio — **Vencidas** (`daysUntilDue < 0`), **Vence hoje** (`daysUntilDue === 0`) e **Próximas** (`daysUntilDue > 0`) —, além de exibir um resumo financeiro compacto no topo, filtro por tipo de conta (`Todas`, `A pagar`, `A receber`) e campo de busca textual por credor/devedor, categoria ou tag.

#### Scenario: Separação de vencimentos do dia atual em grupo próprio
- **WHEN** existem parcelas vencidas em dias anteriores, parcelas com vencimento na data atual e parcelas com vencimento nos próximos dias
- **THEN** a central exibe as seções **Vencidas**, **Vence hoje** e **Próximas** nessa ordem, exibindo a contagem de itens e o valor pendente somado em cada grupo

#### Scenario: Filtragem por tipo e busca textual na fila de alertas
- **WHEN** o usuário seleciona o filtro `A pagar` ou digita parte do nome de um credor, categoria ou tag no campo de busca
- **THEN** a lista e os subtotais visíveis refletem imediatamente apenas os alertas correspondentes, mantendo um estado claro quando nenhum alerta corresponder ao filtro ativo com opção de limpar os filtros

### Requirement: Hierarquia visual financeira clara nos cards e suporte a temas claro e escuro

Cada item de alerta SHALL destacar o nome da contraparte e o valor pendente em Real brasileiro com dígitos tabulares (`tabular-nums`), exibir urgência relativa acompanhada da data de vencimento, identificação da parcela (`N/Total` ou `Única`) e status de baixa parcial (`PARTIAL`), utilizando metadados compactos e tokens semânticos válidos nos temas claro e escuro.

#### Scenario: Exibição de parcela vencida com baixa parcial
- **WHEN** a central exibe um alerta de parcela vencida há 3 dias com status `PARTIAL` e parcela `3/12`
- **THEN** o card destaca o valor pendente restante em negrito, indica o atraso relativo com a data de vencimento, mostra `Parc. 3/12` e sinaliza que já existe valor parcialmente pago/recebido, utilizando cores com contraste adequado tanto no tema claro quanto no tema escuro

### Requirement: Fidelidade dos alertas sem ação de dispensar

A central SHALL NOT oferecer ação para dispensar ou ocultar manualmente alertas de vencimento nem manter lista local de alertas dispensados, de modo que todo alerta ativo permaneça visível até que a parcela correspondente seja quitada, excluída ou tenha sua data de vencimento alterada fora da janela de notificação.

#### Scenario: Ausência da ação de dispensar e integridade do contador
- **WHEN** o usuário visualiza os cards de alerta na central de notificações
- **THEN** nenhum botão `Dispensar` é exibido nos cards e o contador no ícone do sino corresponde integralmente ao total de alertas ativos retornados para a organização atual

### Requirement: Semântica de urgência no badge do sino e ações por papel

O indicador numérico no botão de notificações SHALL refletir a maior urgência ativa (erro para vencidas, aviso para vencimento hoje e destaque primário para próximas). Os cards SHALL exibir verbos claros (`Pagar` ou `Receber`) abrindo o fluxo de conferência rápida, ocultar essa ação para papel `VIEWER` e oferecer atalho para configurações de notificação para `OWNER` e `ADMIN`.

#### Scenario: Cor semântica do badge conforme maior urgência
- **WHEN** a organização possui apenas alertas que vencem hoje (sem parcelas vencidas)
- **THEN** o badge do sino exibe a contagem total com cor de aviso (`warning`), alternando para cor de erro (`error`) se existir ao menos uma parcela vencida ou para a cor primária (`primary`) se houver apenas parcelas futuras

#### Scenario: Restrição de ação de baixa para usuário somente leitura
- **WHEN** um usuário autenticado com papel `VIEWER` na organização atual abre a central de notificações
- **THEN** o usuário visualiza todos os alertas e pode usar `Ver conta`, mas a ação primária `Pagar` / `Receber` não é exibida

### Requirement: Estados de carregamento e resiliência a falhas

A central SHALL exibir indicadores de carregamento em formato skeleton enquanto busca dados iniciais e apresentar estado explícito de erro com botão `Tentar novamente` quando a consulta de alertas falhar, sem mascarar falhas como lista vazia.

#### Scenario: Falha na consulta de alertas não mascarada como lista vazia
- **WHEN** a requisição de alertas de vencimento retorna erro de rede ou servidor
- **THEN** a central exibe uma mensagem clara de falha com botão `Tentar novamente`, sem exibir a mensagem `"Nenhum alerta ativo."`
