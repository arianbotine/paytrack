# organization-scheduling-toggle Specification

## Purpose

Controla a ativação e desativação do módulo de agendamentos por organização no PayTrack, restringindo a configuração exclusivamente a usuários com papel `OWNER`, protegendo navegação e APIs quando desativada e preservando dados financeiros históricos.

## Requirements

### Requirement: Feature toggle de agendamentos configurável exclusivamente por OWNER
A API e a interface web de configurações da organização SHALL expor a flag `schedulingEnabled` (padrão `false`) por organização e restringir sua alteração exclusivamente a usuários autenticados com papel `OWNER` na organização ativa.

#### Scenario: OWNER ativa o módulo de agendamentos
- **WHEN** um usuário com papel `OWNER` altera `schedulingEnabled` para `true` nas configurações da organização ativa
- **THEN** a API persiste `schedulingEnabled = true` na organização do contexto autenticado, retorna o estado atualizado e a aplicação web passa a exibir a entrada de navegação da Agenda

#### Scenario: ADMIN tenta alterar a flag de agendamentos
- **WHEN** um usuário com papel `ADMIN` envia uma requisição `PATCH /api/organization` contendo `schedulingEnabled`
- **THEN** a API rejeita a requisição com status `403 Forbidden` e mensagem em português informando que apenas proprietários podem alterar o módulo de agendamentos, sem modificar a organização

#### Scenario: ADMIN continua editando configurações de notificação normalmente
- **WHEN** um usuário com papel `ADMIN` acessa `/organization-settings` e salva alterações apenas nos campos de notificação sem alterar `schedulingEnabled`
- **THEN** o controle de agendamentos é exibido em estado somente leitura com indicação clara da restrição para `OWNER` e as configurações de notificação são salvas com sucesso

### Requirement: Proteção de rotas, APIs e isolamento entre organizações quando desativada
Quando `schedulingEnabled` estiver `false` para a organização ativa, o sistema SHALL ocultar a Agenda na navegação web, impedir acesso direto à rota da Agenda e rejeitar requisições aos endpoints de agendamentos com status `403 Forbidden`, sem impactar outras organizações ou contas a receber já existentes.

#### Scenario: Requisição direta à API com módulo desativado
- **WHEN** um usuário autenticado de uma organização com `schedulingEnabled = false` chama qualquer endpoint sob `/api/appointments`
- **THEN** a API responde com status `403 Forbidden` e mensagem em português indicando que o módulo de agendamentos não está ativado para a organização

#### Scenario: Troca de organização atualiza visibilidade do módulo
- **WHEN** o usuário troca da Organização A (`schedulingEnabled = true`) para a Organização B (`schedulingEnabled = false`)
- **THEN** a navegação oculta imediatamente o item de Agenda e qualquer acesso direto à rota `/appointments` redireciona ou apresenta estado indisponível sem exibir dados da organização anterior

#### Scenario: Desativação preserva contas a receber históricas
- **WHEN** o `OWNER` altera `schedulingEnabled` de `true` para `false` em uma organização que já possui contas a receber vinculadas a agendamentos
- **THEN** todas as contas a receber, parcelas e baixas existentes permanecem acessíveis e inalteradas no módulo financeiro
