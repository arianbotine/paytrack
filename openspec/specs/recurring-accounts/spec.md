# recurring-accounts Specification

## Purpose

Define o ciclo de vida completo de contas recorrentes de parcela única para Contas a Pagar e Contas a Receber no PayTrack — incluindo configuração de espaçamento e horizonte de término, materialização interna sob demanda (janela móvel com lazy catch-up idempotente), exibição agrupada na interface web, cancelamento irreversível, exclusão geral/individual e feedback visual contínuo.

## Requirements

### Requirement: Criação de série recorrente de parcela única sem baixa imediata
O sistema SHALL permitir criar séries de contas recorrentes tanto para Contas a Pagar quanto para Contas a Receber, garantindo que toda conta gerada pela recorrência possua parcela única (`totalInstallments = 1`), valor integral informado em `Decimal(15,2)`, datas normalizadas em UTC/ISO e isolamento estrito pelo `organizationId` derivado do contexto autenticado, sem permitir registro de pagamento ou recebimento imediato na criação.

#### Scenario: Criação de recorrência com término definido gera todas as ocorrências imediatamente
- **WHEN** um usuário autorizado cria uma conta recorrente informando contraparte, valor, primeiro vencimento, espaçamento (`WEEKLY`, `BIWEEKLY`, `MONTHLY`, `BIMONTHLY`, `QUARTERLY`, `SEMIANNUAL` ou `ANNUAL`) e regra de término definida (`END_OF_YEAR`, `UNTIL_MONTH` ou `OCCURRENCE_COUNT`)
- **THEN** o sistema cria a série recorrente com status `ACTIVE` vinculada ao `organizationId` autenticado e materializa imediatamente todas as contas de parcela única correspondentes ao intervalo configurado, retornando a série e a quantidade de contas geradas

#### Scenario: Criação de recorrência contínua gera janela móvel inicial de 6 meses
- **WHEN** um usuário autorizado cria uma conta recorrente com regra de término `INDEFINITE` (sem data de término)
- **THEN** o sistema cria a série com status `ACTIVE`, materializa imediatamente as contas de parcela única compreendidas na janela móvel inicial de 6 meses a partir do primeiro vencimento e registra a próxima data elegível (`nextOccurrenceDate`) para futuras expansões

#### Scenario: Tentativa de enviar parcelamento maior que 1 ou pagamento imediato em criação recorrente é rejeitada
- **WHEN** uma requisição de criação recorrente informa `installmentCount > 1` ou inclui payload de baixa/pagamento imediato
- **THEN** a API rejeita a requisição com erro de validação explícito em português (`400 Bad Request`) sem criar a série nem gerar contas

#### Scenario: Ajuste seguro de vencimentos em meses com menos dias
- **WHEN** uma recorrência mensal (ou múltipla de meses) usa um dia âncora inexistente em determinado mês (por exemplo, dia 31 em fevereiro ou abril)
- **THEN** a ocorrência daquele mês é agendada para o último dia válido do mês correspondente (ex.: 28/02 ou 29/02 em ano bissexto, 30/04) e as ocorrências subsequentes preservam o dia âncora original (ex.: 31/03, 31/05)

### Requirement: Materialização interna sob demanda (Lazy Catch-up) idempotente
Para séries recorrentes contínuas (`ACTIVE` e `INDEFINITE`), o sistema SHALL materializar automaticamente novas ocorrências de parcela única de forma interna e idempotente ao atender consultas financeiras da organização (mantendo janela mínima de 6 meses e teto de 12 meses conforme filtros), propagando de forma assíncrona e não-bloqueante os lembretes no Google Calendar para assinantes da série.

#### Scenario: Avanço automático da janela móvel após período de inatividade do servidor
- **WHEN** o servidor retorna de inatividade e um usuário autenticado consulta `/payables`, `/receivables`, `/dashboard`, `/reports` ou alertas de vencimento de uma organização com série contínua `ACTIVE` cuja `nextOccurrenceDate` esteja dentro do horizonte alvo (mínimo 6 meses à frente ou data final do filtro limitada a 12 meses)
- **THEN** o sistema materializa em transação todas as ocorrências faltantes até o horizonte alvo antes de compor a resposta, preservando `organizationId` e `Decimal(15,2)`

#### Scenario: Novas ocorrências materializadas propagam lembretes para assinantes do Google Calendar sem bloquear a consulta
- **WHEN** o Lazy Catch-up materializa uma ou mais novas ocorrências para uma série recorrente `ACTIVE` que possui usuários inscritos no Google Calendar
- **THEN** o sistema registra os vínculos pendentes de lembrete para os assinantes e dispara a sincronização externa em segundo plano sem atrasar nem falhar a consulta financeira caso o Google Calendar esteja indisponível ou com autorização expirada

#### Scenario: Execuções concorrentes de catch-up não duplicam contas
- **WHEN** duas ou mais requisições simultâneas da mesma organização disparam a verificação de materialização para a mesma série recorrente
- **THEN** a restrição de unicidade por série e índice/data da ocorrência impede a criação de registros duplicados e todas as requisições concluem sem erro

#### Scenario: Série cancelada nunca gera novas ocorrências
- **WHEN** uma série recorrente está com status `CANCELLED`
- **THEN** o processo interno de Lazy Catch-up ignora a série e nenhuma nova conta é gerada para ela

### Requirement: Visualização agrupada e expansível de contas recorrentes na web
A aplicação web SHALL apresentar contas geradas por uma mesma série recorrente de forma agrupada em uma única linha expansível na tabela desktop (`AccountsTable`) e em card expansível no layout mobile, evitando poluição visual, exibindo o estado da inscrição no Google Calendar do usuário logado quando aplicável e mantendo acesso direto às ações da série e de cada ocorrência individual ao expandir.

#### Scenario: Exibição compacta da série agrupada na listagem
- **WHEN** o usuário visualiza `/payables` ou `/receivables` contendo contas vinculadas a séries recorrentes
- **THEN** cada série aparece agrupada em uma linha principal com badge identificador moderno (`Recorrente • <Espaçamento>`, destacando visualmente estado `Ativa` ou `Cancelada`), indicador discreto de lembretes no Google Calendar quando o usuário estiver inscrito ou possuir alerta de falha/reconexão, valor unitário da próxima ocorrência em dígitos tabulares, próximo vencimento em aberto e indicador de progresso/horizonte (ex.: `2/12 pagas` ou `Contínua até Jun/2027`)

#### Scenario: Ações de inscrição, sincronização de falhas e cancelamento de inscrição na série recorrente
- **WHEN** um usuário autenticado (incluindo `VIEWER`) com Google Calendar ativo visualiza uma série recorrente `ACTIVE` no desktop ou no mobile web
- **THEN** a linha/card e o cabeçalho expandido da série oferecem a ação **"Ativar lembretes no Google Calendar"** quando não inscrito, ou **"Cancelar inscrição no Calendar"** quando já inscrito (além de **"Sincronizar pendentes"** quando existir alguma ocorrência futura em aberto com falha ou pendente), sem poluir a interface para usuários com Google Calendar desconectado

#### Scenario: Expansão da série mostra ocorrências individuais com ações operacionais
- **WHEN** o usuário expande uma linha/card de série recorrente
- **THEN** o painel expandido exibe o cabeçalho de resumo da série (regra, status e ações da série como cancelar recorrência, excluir série e ações do Google Calendar conforme permissões) e a lista ordenada de ocorrências geradas no recorte atual, cada uma com vencimento, valor, status, indicador de lembrete no Google Calendar com reenvio individual em caso de falha e ações operacionais (`Pagar`/`Receber`, `Ver pagamentos`, `Editar` e `Excluir`)

#### Scenario: Agrupamento respeita filtros de período sem distorcer totais
- **WHEN** o usuário aplica filtros de data, status, categoria ou busca na listagem
- **THEN** apenas as ocorrências que atendem aos filtros são exibidas dentro do grupo recorrente (com contagem contextual do recorte) e os totais da faixa de resumo somam exclusivamente essas ocorrências filtradas

### Requirement: Cancelamento irreversível da recorrência com limpeza de futuras pendentes
O sistema SHALL permitir cancelar uma série recorrente `ACTIVE` mediante confirmação explícita alertando sobre a irreversibilidade da ação, encerrando permanentemente a série, removendo automaticamente suas contas futuras ainda pendentes (`PENDING` sem pagamento/alocação) e limpando as assinaturas e eventos correspondentes no Google Calendar sem bloquear o cancelamento financeiro.

#### Scenario: Diálogo de confirmação destaca irreversibilidade e impacto nas contas futuras
- **WHEN** um usuário autorizado aciona `"Cancelar recorrência"` em uma série `ACTIVE`
- **THEN** a interface exibe um diálogo de confirmação explícito informando que a recorrência não poderá ser reativada depois (exigindo criar uma nova conta recorrente caso precise) e quantas contas futuras em aberto serão removidas automaticamente

#### Scenario: Confirmação de cancelamento encerra a série e preserva histórico
- **WHEN** o usuário confirma o cancelamento de uma série recorrente `ACTIVE`
- **THEN** o backend captura os identificadores de eventos no Google Calendar das contas futuras elegíveis antes da exclusão, marca a série como `CANCELLED` com timestamp `cancelledAt`, remove as assinaturas de Google Calendar da série, exclui apenas as contas da série com vencimento futuro e status `PENDING` (sem alocações de pagamento), mantém intactas todas as contas pagas, parciais ou já vencidas, solicita remoção best-effort dos eventos capturados no Google Calendar e retorna a contagem de contas removidas

#### Scenario: Série já cancelada não pode ser reativada nem cancelada novamente
- **WHEN** uma série possui status `CANCELLED`
- **THEN** a interface não oferece opção de reativar ou cancelar novamente e a API rejeita qualquer tentativa de reativação ou novo cancelamento com erro claro em português

### Requirement: Exclusão individual e exclusão geral de contas recorrentes
O sistema SHALL suportar tanto a exclusão individual de uma conta gerada (preservando a série e demais ocorrências) quanto a exclusão geral da série recorrente, protegendo a rastreabilidade financeira quando existirem pagamentos ou recebimentos vinculados e removendo (best-effort) eventuais eventos vinculados no Google Calendar.

#### Scenario: Exclusão individual de uma ocorrência gerada
- **WHEN** um usuário autorizado exclui uma conta individual pertencente a uma série recorrente
- **THEN** apenas aquela conta é excluída seguindo as regras existentes de exclusão de conta (incluindo remoção best-effort de seu eventual evento no Google Calendar), mantendo a série recorrente, suas assinaturas e as demais ocorrências intactas

#### Scenario: Exclusão geral de série sem baixas vinculadas
- **WHEN** um usuário autorizado solicita a exclusão geral de uma série recorrente cujas ocorrências não possuem pagamentos/recebimentos alocados
- **THEN** o sistema captura os identificadores de eventos no Google Calendar vinculados às contas da série, exclui a série recorrente, suas assinaturas e todas as suas contas vinculadas dentro de uma única transação isolada por `organizationId` e remove de forma best-effort os eventos capturados no Google Calendar

#### Scenario: Bloqueio de exclusão geral quando existem contas pagas ou parciais
- **WHEN** um usuário autorizado tenta excluir a série recorrente inteira e ao menos uma ocorrência já possui pagamento/recebimento vinculado (`PAID` ou `PARTIAL`)
- **THEN** o backend bloqueia a exclusão geral retornando erro claro em português (`409 Conflict` ou `400 Bad Request`) informando quantas contas possuem pagamento registrado e orientando o usuário a cancelar a recorrência (para remover apenas as futuras em aberto) ou estornar os pagamentos antes de excluir a série

### Requirement: Feedback visual explícito em todos os fluxos internos de recorrência
A aplicação web SHALL comunicar claramente ao usuário o estado de carregamento durante qualquer operação interna de recorrência e o resultado exato ao finalizar, atendendo aos critérios de acessibilidade (`aria-live="polite"`, foco preservado e mensagens claras em português).

#### Scenario: Feedback de criação, cancelamento e exclusão
- **WHEN** o usuário aciona criação de conta recorrente, cancelamento de recorrência ou exclusão de série/ocorrência
- **THEN** o botão de ação entra em estado de carregamento com rótulo descritivo (`"Gerando contas recorrentes..."`, `"Cancelando recorrência..."`, `"Excluindo série recorrente..."`), impede submissões duplicadas e exibe notificação de conclusão com o resumo exato da operação ao terminar

#### Scenario: Feedback transparente quando o Lazy Catch-up gera novas contas em leitura
- **WHEN** o usuário abre `/payables` ou `/receivables`, altera filtros ou aciona `"Atualizar"` e o processamento interno de Lazy Catch-up materializa uma ou mais novas ocorrências
- **THEN** durante a consulta a interface exibe indicador claro de atualização/carregamento e, ao concluir, apresenta notificação objetiva informando quantas novas contas recorrentes foram geradas automaticamente para o período (sem exibir ruído quando nenhuma conta nova for gerada)

### Requirement: Materialização em lote de ocorrências de contas recorrentes
O sistema SHALL materializar em lote as ocorrências de contas recorrentes (contas a pagar ou a receber, parcelas únicas e vínculos de tags) tanto na criação quanto no lazy catch-up contínuo, preservando idempotência, isolamento por `organizationId` e precisão `Decimal(15,2)`.

#### Scenario: Criação de série recorrente com muitas ocorrências em alta latência
- **WHEN** um usuário cria uma conta recorrente com até 120 ocorrências em um ambiente com latência elevada entre API e banco
- **THEN** as contas, parcelas e vínculos de tags são inseridos em lote dentro de uma única transação com perfil de lote, sem timeout por loop sequencial

#### Scenario: Lazy catch-up concorrente preserva idempotência
- **WHEN** duas requisições financeiras concorrentes acionam a materialização da mesma série recorrente contínua
- **THEN** apenas uma ocorrência é criada por `occurrenceIndex` (sem duplicatas), o contador `generatedCount` reflete exatamente as ocorrências materializadas e a operação é concluída em lote sob o lock da série
