# Spec Delta: accounts-web-creation-ux

## MODIFIED Requirements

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
