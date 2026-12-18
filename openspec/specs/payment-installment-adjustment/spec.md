# payment-installment-adjustment Specification

## Purpose

Permite que o usuário opte explicitamente por ajustar o valor da parcela (para cima ou para baixo) ao valor efetivamente pago ou recebido durante o registro de pagamento ou recebimento, mantendo a opção padrão de baixa parcial e a integridade financeira das contas e itens detalhados em todos os canais.

## Requirements

### Requirement: Opção explícita de ajuste do valor da parcela no registro de pagamento ou recebimento

A API de registro de pagamentos (incluindo o endpoint rápido e os endpoints de baixa do BFF mobile) SHALL aceitar um parâmetro booleano opcional `adjustInstallmentAmount` (padrão `false`) que autoriza ajustar o valor total da parcela para quitar a parcela com o valor informado.

#### Scenario: Redução do valor da parcela pendente ao registrar pagamento ou recebimento com ajuste
- **WHEN** o usuário registra um pagamento ou recebimento com valor inferior ao saldo pendente de uma parcela sem baixas anteriores e informa `adjustInstallmentAmount = true`
- **THEN** o valor total da parcela é atualizado para o valor informado, a parcela passa ao status `PAID`, e o valor total, valor pago/recebido e status da conta-pai são recalculados na mesma transação

#### Scenario: Aumento do valor da parcela ao registrar pagamento ou recebimento com ajuste
- **WHEN** o usuário registra um pagamento ou recebimento com valor superior ao saldo pendente e informa `adjustInstallmentAmount = true`
- **THEN** o sistema ajusta o valor total da parcela para `já pago/recebido + valor informado`, marca a parcela como `PAID`, recalcula a conta-pai e conclui o registro sem exigir confirmação adicional de overpayment

#### Scenario: Ajuste em parcela que já possui baixa parcial anterior
- **WHEN** uma parcela de R\$ 1.000,00 já possui R\$ 400,00 pagos/recebidos (saldo pendente de R\$ 600,00) e o usuário registra R\$ 500,00 com `adjustInstallmentAmount = true`
- **THEN** o valor total da parcela é atualizado para R\$ 900,00 (`400 + 500`), o total pago/recebido passa a R\$ 900,00, a parcela é marcada como `PAID` e a conta-pai é recalculada

#### Scenario: Registro sem ajuste com valor menor preserva baixa parcial
- **WHEN** o usuário registra um pagamento ou recebimento com valor menor que o saldo pendente e `adjustInstallmentAmount = false` (ou omitido)
- **THEN** o valor total da parcela permanece inalterado e a parcela passa (ou permanece) no status `PARTIAL`

#### Scenario: Registro sem ajuste com valor maior mantém rede de segurança de overpayment
- **WHEN** o usuário registra um pagamento ou recebimento com valor maior que o saldo pendente, `adjustInstallmentAmount = false` e `confirmOverpayment = false`
- **THEN** o sistema rejeita a operação com erro `422` (`OVERPAYMENT_CONFIRMATION_REQUIRED`) retornando os detalhes das parcelas excedidas para confirmação explícita

### Requirement: Proteção de integridade dos itens detalhados de parcela a pagar

Ao reduzir o valor de uma parcela de conta a pagar durante um pagamento com `adjustInstallmentAmount = true`, o sistema SHALL impedir que o novo valor total da parcela fique menor que a soma dos itens detalhados vinculados à parcela dentro da mesma organização.

#### Scenario: Tentativa de reduzir parcela a pagar abaixo da soma dos itens detalhados
- **WHEN** uma parcela de conta a pagar possui itens detalhados somando R\$ 800,00 e o usuário tenta registrar pagamento com `adjustInstallmentAmount = true` resultando em novo valor total de R\$ 700,00
- **THEN** o sistema aborta a transação sem criar o pagamento nem alterar a parcela e retorna erro `400` em português informando que o valor da parcela não pode ser menor que a soma dos itens detalhados

### Requirement: Controle de ajuste do valor da parcela na interface web

O diálogo de registro rápido de pagamento/recebimento no frontend web SHALL exibir uma opção desmarcada por padrão para ajustar o valor da parcela ao valor informado sempre que o valor digitado for positivo e diferente do saldo pendente, informando claramente ao usuário o efeito da escolha.

#### Scenario: Valor informado menor que o saldo pendente na web
- **WHEN** o usuário informa um valor menor que o saldo pendente no diálogo de pagamento/recebimento
- **THEN** a opção de ajustar o valor da parcela é exibida desmarcada, mostrando alerta de pagamento/recebimento parcial; ao marcar a opção, o feedback passa a informar o novo valor total da parcela e que ela será quitada, enviando `adjustInstallmentAmount = true` na submissão

#### Scenario: Valor informado maior que o saldo pendente na web com opção marcada
- **WHEN** o usuário informa um valor maior que o saldo pendente e marca a opção de ajustar o valor da parcela
- **THEN** o formulário exibe o novo valor total previsto da parcela e envia `adjustInstallmentAmount = true`, concluindo o registro diretamente sem abrir diálogo adicional de confirmação

### Requirement: Paridade da opção de ajuste no aplicativo mobile

O modal de pagamento/recebimento do aplicativo mobile SHALL oferecer a mesma opção desmarcada por padrão para ajustar o valor da parcela quando o valor informado diferir do saldo pendente, repassando `adjustInstallmentAmount` ao BFF mobile.

#### Scenario: Pagamento ou recebimento com ajuste marcado no app mobile
- **WHEN** o usuário informa um valor menor ou maior que o saldo pendente no modal de pagamento do app mobile, ativa a opção de ajustar o valor da parcela e confirma
- **THEN** o aplicativo permite a submissão sem bloquear valores acima do saldo e envia `adjustInstallmentAmount = true` para o BFF mobile

#### Scenario: Valor acima do saldo pendente no app mobile com opção desmarcada
- **WHEN** o usuário informa um valor maior que o saldo pendente com a opção de ajuste desmarcada e toca em confirmar
- **THEN** o aplicativo exibe uma confirmação explícita informando que o valor excede o saldo da parcela e, se o usuário confirmar o ajuste, envia a requisição com `adjustInstallmentAmount = true`
