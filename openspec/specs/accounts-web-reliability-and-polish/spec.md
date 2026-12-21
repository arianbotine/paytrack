# Accounts Web Reliability and Polish Specification

## Purpose

Define os requisitos de confiabilidade operacional, alinhamento RBAC, acessibilidade WCAG 2.1 AA, confirmações financeiras seguras, padronização terminológica e polimento visual das telas web de Contas a Pagar e Contas a Receber.

## Requirements

### Requirement: Alinhamento de permissões RBAC na interface de contas
As telas web de Contas a Pagar (`/payables`) e Contas a Receber (`/receivables`) SHALL refletir as permissões do papel do usuário na organização ativa (`OWNER`, `ADMIN`, `ACCOUNTANT`, `VIEWER`), exibindo apenas ações compatíveis com o papel autenticado.

#### Scenario: Usuário VIEWER acessa Contas a Pagar ou Contas a Receber
- **WHEN** um usuário autenticado com papel `VIEWER` abre `/payables` ou `/receivables` (desktop ou mobile)
- **THEN** o botão `"Nova Conta"` e as ações de editar, excluir, registrar pagamento/recebimento, adicionar parcelas e editar parcelas inline não são exibidos, permanecendo visíveis apenas a leitura e o histórico

#### Scenario: Usuário ACCOUNTANT acessa Contas a Pagar ou Contas a Receber
- **WHEN** um usuário autenticado com papel `ACCOUNTANT` abre `/payables` ou `/receivables`
- **THEN** as ações de criação, edição, baixa e gestão de parcelas estão disponíveis, enquanto a ação de excluir conta não é exibida

#### Scenario: Usuário OWNER ou ADMIN acessa Contas a Pagar ou Contas a Receber
- **WHEN** um usuário autenticado com papel `OWNER` ou `ADMIN` abre `/payables` ou `/receivables`
- **THEN** todas as ações operacionais, incluindo exclusão de contas, estão disponíveis

### Requirement: Acessibilidade WCAG 2.1 AA em tabelas, parcelas e formulários de conta
Os componentes de listagem e criação de contas SHALL ser totalmente operáveis por teclado e leitores de tela, sem conteúdo funcional restrito a hover.

#### Scenario: Seleção de parcelas no pagamento imediato via teclado
- **WHEN** o usuário navega por teclado até as opções de parcela do `InlinePaymentForm` no `AccountFormDialog`
- **THEN** cada opção recebe foco visível, expõe estado semântico (`role="checkbox"` e `aria-checked`) e alterna seleção com `Enter` ou `Space`

#### Scenario: Navegação por teclado e leitor de tela na tabela desktop
- **WHEN** um usuário navega por teclado ou leitor de tela em `AccountsTable`
- **THEN** o botão de expansão informa `aria-expanded` e `aria-label` contextual, todos os botões de ícone possuem `aria-label` descritivo e observações, tags de parcela e itens detalhados podem ser inspecionados sem depender exclusivamente de hover

### Requirement: Edição inline resiliente de parcelas
A edição inline de valor e data de vencimento na subtabela de parcelas SHALL impedir edições concorrentes, suportar atalhos de teclado e preservar o valor digitado em caso de erro.

#### Scenario: Confirmação e cancelamento por teclado na edição inline
- **WHEN** o usuário edita o valor ou a data de vencimento de uma parcela inline e pressiona `Enter` ou `Escape`
- **THEN** `Enter` dispara a validação e salvamento da parcela e `Escape` cancela a edição restaurando a visualização anterior

#### Scenario: Falha ou valor inválido na edição inline
- **WHEN** o usuário informa um valor menor ou igual a zero ou a requisição de atualização falha na API
- **THEN** o editor permanece aberto preservando o valor digitado e exibindo mensagem de erro clara em português, sem fechar silenciosamente

#### Scenario: Prevenção de editores concorrentes
- **WHEN** o usuário inicia a edição inline de outro campo ou de outra parcela enquanto um editor já está aberto
- **THEN** o editor anterior é fechado automaticamente garantindo apenas um editor ativo por vez

### Requirement: Confirmações financeiras seguras e proteção contra perda de rascunho
Operações com impacto financeiro ou descarte de formulário SHALL comunicar claramente as consequências antes da confirmação.

#### Scenario: Confirmação de overpayment com resumo numérico
- **WHEN** o usuário registra um valor maior que o saldo pendente e aciona o fluxo de confirmação de overpayment
- **THEN** o diálogo utiliza estilo de alerta não destrutivo (`warning` ou `primary`), exibe estado de carregamento durante o envio e apresenta explicitamente o saldo atual, o valor informado e o acréscimo na parcela

#### Scenario: Exclusão de conta com baixas registradas
- **WHEN** um usuário autorizado aciona a exclusão de uma conta que já possui pagamentos ou recebimentos registrados
- **THEN** o diálogo exibe o resumo do impacto financeiro (valor total, valor já liquidado e parcelas) e exige marcação explícita de ciência antes de habilitar a confirmação

#### Scenario: Fechamento de formulário com alterações não salvas
- **WHEN** o usuário tenta fechar `AccountFormDialog` ou `InstallmentEditDialog` via backdrop, `Escape` ou cancelar havendo alterações não salvas (`isDirty`)
- **THEN** o sistema solicita confirmação antes de descartar o rascunho

### Requirement: Estados vazios diferenciados e recuperação de erro
As listagens de Contas a Pagar e Contas a Receber SHALL distinguir ausência de resultados filtrados de base vazia e oferecer recuperação explícita em caso de falha de carregamento.

#### Scenario: Nenhum resultado com filtros ativos
- **WHEN** a listagem retorna zero contas enquanto há filtros ativos
- **THEN** o estado vazio informa que nenhuma conta corresponde aos filtros aplicados e oferece o botão `"Limpar filtros"`

#### Scenario: Base vazia sem filtros ativos
- **WHEN** a listagem retorna zero contas sem filtros ativos
- **THEN** o estado vazio orienta o primeiro cadastro e exibe o botão `"Nova Conta"` quando o papel do usuário permitir criação

#### Scenario: Erro ao carregar listagem
- **WHEN** a consulta da listagem falha
- **THEN** o sistema exibe mensagem amigável em português acompanhada de botão `"Tentar novamente"` que refaz a requisição

### Requirement: Padronização terminológica integral para Fornecedor, Cliente e Recebimento
Toda a interface voltada ao usuário em Contas a Pagar, Contas a Receber, filtros, formulários, diálogos e mensagens SHALL utilizar consistentemente **Fornecedor** para contas a pagar, **Cliente** para contas a receber e **recebimento(s)** em fluxos de contas a receber, sem resquícios de "Credor", "Devedor" ou "pagamento" em contextos de recebíveis.

#### Scenario: Consistência de rótulos em Contas a Pagar
- **WHEN** o usuário percorre a listagem, o painel de filtros, o formulário de criação/edição e o diálogo de baixa em Contas a Pagar
- **THEN** todas as referências à contraparte usam `"Fornecedor"` de forma uniforme

#### Scenario: Consistência de rótulos em Contas a Receber
- **WHEN** o usuário percorre a listagem, o painel de filtros, o formulário de criação/edição, a exclusão e o diálogo de baixa rápida em Contas a Receber
- **THEN** todas as referências à contraparte usam `"Cliente"` e os textos operacionais usam `"recebimento"` / `"recebimentos"` (ex.: `"Data e Hora do Recebimento"`, `"Forma de Recebimento"`)

### Requirement: Polimento visual, tipografia tabular e consistência operacional
As telas de Contas a Pagar e Contas a Receber SHALL manter leitura financeira precisa, ausência de animações decorativas contínuas e comportamento consistente entre desktop e mobile.

#### Scenario: Alinhamento numérico e ausência de ruído visual na tabela desktop
- **WHEN** o usuário visualiza contas e parcelas na tabela desktop ou nas prévias de parcelamento
- **THEN** valores, datas e contadores utilizam dígitos tabulares (`tabular-nums`), chips `"Vencido"` não executam animação infinita (`pulse`), linhas carregadas via scroll infinito não sofrem atraso cumulativo de entrada, emojis decorativos não aparecem em células/formulários e contas `1/1` exibem `"Única"`

#### Scenario: Autocomplete acessível, responsividade e consistência de detalhes
- **WHEN** o usuário interage com o Autocomplete de Fornecedor/Cliente, visualiza a tabela em largura `md`, consulta histórico de baixas com múltiplas alocações ou edita uma parcela a pagar com itens detalhados
- **THEN** o Autocomplete exibe opções iniciais sem exigir digitação prévia, a tabela permite rolagem horizontal (`overflowX: 'auto'`), o `StatusChip` mobile preserva o status `"Parcial"` sem sobrescrevê-lo por `"Vencido"`, o fechamento do histórico em recebíveis não causa flicker, todas as alocações são listadas no histórico e `EditInstallmentDialog` de payables separa Dados da Parcela e Itens Detalhados em abas com microcopy claro nas regras financeiras sensíveis
