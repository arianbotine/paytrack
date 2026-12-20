# due-alert-account-navigation Specification

## Purpose

Define a navegação contextual ("Ver conta") a partir de um alerta de vencimento até a tela de Contas a Pagar ou Contas a Receber, garantindo que o usuário chegue diretamente na conta e parcela correspondentes sem precisar localizá-las manualmente.

## ADDED Requirements

### Requirement: Exposição do identificador da contraparte nos alertas de vencimento

O endpoint `GET /notifications/due-alerts` SHALL incluir em cada item retornado o campo `counterpartyId` contendo o identificador do fornecedor (`vendor.id`) para alertas `PAYABLE` ou do cliente/devedor (`customer.id`) para alertas `RECEIVABLE`, preservando estritamente o isolamento multi-tenant pela organização autenticada.

#### Scenario: Retorno de alertas de contas a pagar e a receber com counterpartyId
- **WHEN** um usuário autenticado consulta `GET /notifications/due-alerts`
- **THEN** cada item `PAYABLE` retorna `counterpartyId` igual ao `id` do fornecedor vinculado à conta e cada item `RECEIVABLE` retorna `counterpartyId` igual ao `id` do cliente vinculado à conta

### Requirement: Navegação contextual "Ver conta" com filtro, expansão e destaque da parcela

Ao acionar `Ver conta` em um alerta da central de notificações, a aplicação web SHALL fechar a central e navegar para `/payables` (quando `PAYABLE`) ou `/receivables` (quando `RECEIVABLE`) aplicando via parâmetros de URL o filtro pelo credor/devedor (`vendorId` ou `customerId`) e o contexto de foco da conta (`accountId`) e parcela (`installmentId`), expandindo automaticamente a conta alvo e destacando visualmente a parcela correspondente tanto no layout desktop quanto no mobile.

#### Scenario: Navegação de um alerta a pagar para a conta correspondente
- **WHEN** o usuário clica em `Ver conta` em um alerta `PAYABLE`
- **THEN** a central fecha, a aplicação navega para `/payables` com o filtro de fornecedor já selecionado na barra de filtros para o `counterpartyId` do alerta, expande automaticamente a conta correspondente ao `accountId` e destaca a parcela correspondente ao `installmentId`

#### Scenario: Navegação de um alerta a receber estando já na tela de Contas a Receber
- **WHEN** o usuário já está em `/receivables` e clica em `Ver conta` em um alerta `RECEIVABLE` diferente do filtro atual
- **THEN** os parâmetros de busca são atualizados para o `customerId`, `accountId` e `installmentId` do alerta selecionado, a listagem refiltra para o cliente correspondente e a conta/parcela alvo é expandida e destacada

#### Scenario: Limpeza manual dos filtros após navegação contextual
- **WHEN** o usuário limpa o filtro de fornecedor/cliente na barra de filtros da tela de destino após chegar via `Ver conta`
- **THEN** os parâmetros de foco da URL são limpos e a listagem volta a exibir todas as contas normalmente sem reaplicar o filtro anterior
