# accounts-web-creation-ux Specification

## Purpose

Define os requisitos de experiência do usuário, agilidade operacional, clareza de campos obrigatórios versus opcionais, sugestões facilitadoras e prevenção de erros no formulário web de criação e edição de Contas a Pagar e Contas a Receber.

## Requirements

### Requirement: Fluxo natural com classificação integrada, validação discreta e ações sempre acessíveis
O formulário web de criação de Contas a Pagar e Contas a Receber SHALL organizar seus campos na sequência natural de preenchimento — `Fornecedor`/`Cliente`, `Categoria` e `Tags`, `Valor`, `Data de Vencimento` e parcelamento, seguidos por `Observações` e baixa imediata recolhidos por padrão — sem exibir rótulos ruidosos de `"Obrigatório"` ou `"Opcional"`, mantendo o modal compacto no desktop com cabeçalho e barra de ações sempre fixos e acessíveis sem necessidade de rolar até o final para clicar nos botões.

#### Scenario: Abertura do formulário com foco automático, classificação entre contraparte e valor e botões sempre visíveis
- **WHEN** o usuário abre o diálogo de criação de Conta a Pagar ou Conta a Receber em visualização web
- **THEN** o foco inicial é posicionado automaticamente em `Fornecedor` (ou `Cliente`), `Categoria` e `Tags` aparecem posicionados logo abaixo entre `Fornecedor`/`Cliente` e `Valor`, nenhum campo ou seção exibe os termos `"Obrigatório"` ou `"Opcional"`, `Observações` inicia recolhida (`"+ Adicionar observação"`) e os botões de ação (`Cancelar`, `Criar e nova`, `Criar`) permanecem fixos e visíveis na base do modal mesmo quando seções expansíveis forem abertas

#### Scenario: Direcionamento moderno e discreto quando um campo essencial é esquecido
- **WHEN** o usuário tenta enviar o formulário sem preencher `Fornecedor`/`Cliente`, `Valor` ou `Data de Vencimento`
- **THEN** o formulário destaca o campo pendente com mensagem de erro clara inline e direciona o foco automaticamente para o primeiro campo que precisa de atenção

#### Scenario: Observações abertas automaticamente quando já há conteúdo
- **WHEN** o usuário abre o formulário em modo de edição ou duplicação de uma conta que já possui observações preenchidas
- **THEN** o campo `Observações` inicia expandido exibindo o texto existente

### Requirement: Parcelamento rápido com prévia compacta e integridade de modo de valor
O formulário web SHALL oferecer alternância entre `Única / Parcelada` (padrão) e `Recorrente` na criação de contas. No modo `Única / Parcelada`, mantém a seleção rápida de parcelamento (`À vista`, `2x`, `3x`, `6x`, `12x` e customizada) com resumo financeiro em uma linha, cronograma expansível e retorno seguro ao modo `"Valor"` em `1x`. No modo `Recorrente`, fixa a condição em parcela única (`1x`) e exibe espaçamento, regra de término e prévia compacta expansível das datas geradas.

#### Scenario: Seleção rápida de parcelas e prévia compacta
- **WHEN** o usuário está no modo `Única / Parcelada`, seleciona um parcelamento maior que `1x` (por exemplo `3x`) e informa um valor positivo e data de vencimento
- **THEN** o formulário exibe um resumo compacto com dígitos tabulares (quantidade de parcelas, valor por parcela e intervalo de datas) e um controle expansível para visualizar o cronograma detalhado de datas sem sobrecarregar a rolagem vertical nem simular clicabilidade nos itens somente leitura

#### Scenario: Retorno para à vista após usar modo de valor por parcela
- **WHEN** o usuário ativa parcelamento, alterna a entrada para `"Valor por Parcela"` e em seguida retorna para `"À vista"` (`1x`)
- **THEN** o campo de valor retorna automaticamente ao modo `"Valor"` (total) e sincroniza o valor total sem travar o formulário

#### Scenario: Alternância para modo Recorrente substitui parcelamento e exibe configuração de frequência e término
- **WHEN** o usuário seleciona o modo `Recorrente` no diálogo de criação de Conta a Pagar ou Conta a Receber
- **THEN** o seletor de parcelamento é ocultado (fixando cada ocorrência como parcela única `1x`), o formulário exibe chips rápidos de espaçamento (`Semanal`, `Quinzenal`, `Mensal`, `Anual` e seletor para `Bimestral`, `Trimestral`, `Semestral`), opções de término (`Sem data de término`, `Até o final do ano`, `Até mês/ano específico`, `Após N ocorrências`) e uma prévia compacta expansível das datas e valores que serão gerados

### Requirement: Entrada de valor estilo ATM com integridade ao limpar e suporte a colagem
O campo monetário web SHALL preservar a digitação contínua estilo ATM (centavos da direita para a esquerda), exibir `placeholder="0,00"` com dígitos tabulares, limpar efetivamente o valor do formulário quando esvaziado e interpretar valores colados com separador decimal explícito.

#### Scenario: Limpeza do campo de valor remove valor anterior
- **WHEN** o usuário preenche um valor em `Valor *`, depois apaga todo o conteúdo do campo e tenta enviar o formulário
- **THEN** o estado do formulário reflete ausência de valor e exibe erro de validação impedindo o envio silencioso do valor anterior

#### Scenario: Digitação ATM preservada e colagem decimal suportada
- **WHEN** o usuário digita dígitos sequenciais em `Valor *` (ex.: `15000`)
- **THEN** o campo formata continuamente como `150,00`
- **WHEN** o usuário cola um valor com separador decimal explícito (ex.: `1.500,50` ou `1500.50`)
- **THEN** o campo interpreta corretamente o valor `1500.50` e exibe `1.500,50`

### Requirement: Sugestões facilitadoras de histórico não intrusivas
Ao criar uma nova conta, o formulário web SHALL manter o auto-preenchimento da última categoria utilizada pelo Fornecedor/Cliente com indicação textual acessível e apresentar sugestões clicáveis e opcionais de último valor e últimas tags sem forçar o usuário a usá-las.

#### Scenario: Feedback claro de categoria sugerida automaticamente
- **WHEN** o usuário seleciona um Fornecedor ou Cliente com histórico anterior e a última categoria é preenchida automaticamente
- **THEN** uma legenda discreta próxima ao campo informa `"Sugerida da última conta"` (anunciada via `aria-live="polite"`) e o usuário pode alterá-la ou limpá-la livremente

#### Scenario: Sugestões clicáveis com prévia para valor e tags
- **WHEN** existe uma conta anterior para a combinação de Fornecedor/Cliente e Categoria selecionada com valor ou tags preenchidos
- **THEN** o formulário exibe chips facilitadores discretos mostrando a prévia do que será aplicado (ex.: `"Usar último: R$ 482,10"` e `"Usar últimas tags: Fixo, Luz"`); clicar aplica o valor/tags em um clique, e ignorar não bloqueia nem atrapalha o preenchimento manual

#### Scenario: Duplicação preserva a categoria da conta de origem
- **WHEN** o usuário abre o formulário via ação `"Duplicar"` de uma conta existente
- **THEN** a categoria da conta duplicada é preservada sem ser limpa nem sobrescrita pela consulta automática da última conta

### Requirement: Visibilidade multi-tenant, resumo financeiro pré-envio e lançamento em sequência
O formulário web SHALL identificar a organização ativa no cabeçalho, apresentar um resumo financeiro em uma linha antes da confirmação, suportar envio por atalho de teclado (`Ctrl/Cmd+Enter`) e oferecer a ação `"Criar e nova"` para lançamentos consecutivos.

#### Scenario: Identificação da organização ativa e resumo pré-envio
- **WHEN** o usuário está criando uma conta a pagar ou a receber
- **THEN** o cabeçalho do modal exibe o nome da organização ativa e uma faixa de resumo acima das ações finais apresenta em dígitos tabulares o valor total, condição de parcelamento, vencimento inicial e status esperado após criação

#### Scenario: Lançamento consecutivo com "Criar e nova"
- **WHEN** o usuário preenche uma nova conta e aciona `"Criar e nova"`
- **THEN** a conta é salva normalmente com notificação de sucesso, o modal permanece aberto com todos os campos limpos para um novo lançamento e o foco retorna automaticamente para `Fornecedor *` (ou `Cliente *`)

#### Scenario: Envio rápido pelo teclado
- **WHEN** o usuário pressiona `Ctrl+Enter` (Windows/Linux) ou `Cmd+Enter` (macOS) com o formulário válido
- **THEN** o formulário executa o envio principal de criação/edição da conta

### Requirement: Baixa inline sempre visível, rápida e sem bloqueio silencioso
No modo de criação `Única / Parcelada`, a opção de baixa imediata SHALL permanecer sempre visível, com data simples (`type="date"`), atalhos rápidos de forma de pagamento/recebimento, seleção em lote de parcelas e validação inline sem desabilitar silenciosamente o envio. No modo de criação `Recorrente`, a seção de baixa inline SHALL permanecer oculta e indisponível, registrando apenas as contas programadas sem pagamento imediato.

#### Scenario: Toggle sempre visível mesmo antes de informar o valor
- **WHEN** o usuário abre o diálogo de criação no modo padrão (`Única / Parcelada`) antes de digitar um valor
- **THEN** o controle `"Já foi pago agora?"` (ou `"Já foi recebido agora?"`) já está visível; se ativado sem valor preenchido, orienta inline a informar o valor acima para calcular as parcelas da baixa

#### Scenario: Baixa inline oculta e limpa ao alternar para modo Recorrente
- **WHEN** o usuário alterna o formulário de criação para o modo `Recorrente` (mesmo que tenha ativado a baixa inline anteriormente)
- **THEN** a seção de baixa inline é ocultada, seus dados temporários são limpos para não serem enviados no payload e nenhum pagamento imediato é registrado na criação

#### Scenario: Preenchimento rápido de baixa inline com data simples e chips de método
- **WHEN** o usuário ativa a baixa inline em uma conta no modo `Única / Parcelada` com valor preenchido
- **THEN** a 1ª parcela (ou parcela única) é selecionada automaticamente, contas parceladas oferecem a ação `"Selecionar todas"`, o campo de data usa `type="date"` pré-preenchido com a data de hoje e os métodos mais frequentes (`PIX`, `Boleto`, `Transferência`) aparecem como chips de 1 clique ao lado do seletor para demais métodos

#### Scenario: Erros de validação exibidos no campo correto e regra de baixa integral visível
- **WHEN** o usuário ativa a baixa inline e tenta enviar sem método ou com data inválida
- **THEN** cada mensagem de erro é exibida junto ao seu próprio campo (`paymentDate` ou `paymentMethod`), e a nota informando que a baixa na criação aceita apenas parcelas integrais fica visível na seção expandida

### Requirement: Proteção de rascunho consistente e acessibilidade WCAG 2.1 AA
O formulário web SHALL rastrear alterações programáticas no estado de rascunho (`isDirty`) e cumprir contraste, rotulagem e alvos de toque WCAG 2.1 AA em todos os controles interativos.

#### Scenario: Confirmação de descarte ao alterar apenas valor ou parcelas
- **WHEN** o usuário altera apenas o valor monetário ou a quantidade de parcelas e tenta fechar o diálogo
- **THEN** o formulário reconhece alterações não salvas e exibe o diálogo de confirmação de descarte

#### Scenario: Rotulagem acessível e contraste em chips de tags
- **WHEN** o usuário navega com teclado ou leitor de tela e visualiza chips de tags coloridas
- **THEN** todos os botões de ícone possuem `aria-label` descritivo, todos os `<Select>` possuem `labelId` vinculado ao `<InputLabel>`, os chips de tags calculam cor de texto com contraste mínimo `4.5:1` sobre a cor de fundo da tag e os alvos interativos atendem ao tamanho mínimo acessível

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
