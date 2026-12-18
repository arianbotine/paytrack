# due-alert-synchronization Specification

## Purpose

Garante que os alertas de vencimento exibidos na central de notificações reflitam imediatamente alterações realizadas em contas, parcelas e itens detalhados, evitando saldos obsoletos ao abrir o registro rápido de pagamento ou recebimento.

## Requirements

### Requirement: Invalidação imediata dos alertas após mutações de contas, parcelas e itens

O sistema SHALL atualizar os alertas de vencimento imediatamente após criação, edição ou exclusão de contas a pagar ou a receber, edição, exclusão ou adição de parcelas e criação, edição ou exclusão de itens detalhados de parcela, sem depender do próximo ciclo de polling.

#### Scenario: Edição do valor de uma parcela seguida de abertura das notificações
- **WHEN** o usuário altera o valor de uma parcela pendente que aparece nos alertas de vencimento e abre a central de notificações em seguida
- **THEN** o alerta correspondente exibe o novo valor pendente atualizado e, ao iniciar o registro rápido por esse alerta, o diálogo abre preenchido com o valor atualizado

#### Scenario: Alteração de data de vencimento, exclusão de parcela ou alteração de itens detalhados
- **WHEN** o usuário altera a data de vencimento de uma parcela, exclui uma conta/parcela ou modifica itens detalhados que alteram o valor da parcela
- **THEN** a lista e a contagem de alertas de vencimento são atualizadas automaticamente para refletir o estado atual

### Requirement: Atualização sob demanda na abertura da central de notificações sem snapshot obsoleto

Ao abrir a central de notificações de vencimento, o sistema SHALL solicitar dados atualizados de alertas e SHALL manter o item selecionado para registro rápido sincronizado com o estado mais recente retornado pela lista de alertas.

#### Scenario: Abertura da central de notificações após atualização recente
- **WHEN** o usuário abre o painel de notificações de vencimento
- **THEN** os alertas são revalidados em segundo plano e o registro rápido aberto a partir de um alerta utiliza o valor total e pendente mais recente da parcela correspondente
