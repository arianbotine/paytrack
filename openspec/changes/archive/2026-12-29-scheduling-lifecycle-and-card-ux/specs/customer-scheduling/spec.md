## MODIFIED Requirements

### Requirement: Ciclo de vida de agendamentos vinculado a clientes cadastrados
O sistema SHALL gerenciar o ciclo de vida de agendamentos vinculados a clientes da organização ativa nos estados `SCHEDULED`, `CONFIRMED`, `COMPLETED`, `CANCELLED` (com motivo opcional e liberação imediata do horário) e `NO_SHOW` (permitido apenas quando `agora >= startsAt`). Ao remarcar a partir de `CANCELLED` ou `NO_SHOW`, o sistema SHALL preservar o registro original, manter o horário anterior livre e criar um novo agendamento independente.

#### Scenario: Cancelar agendamento libera o horário imediatamente
- **WHEN** um `OWNER` ou `ADMIN` cancela um agendamento informando ou omitindo o motivo
- **THEN** o status muda para `CANCELLED`, o timestamp e motivo de cancelamento são registrados, o registro permanece no histórico e o intervalo volta a aparecer como disponível para novos agendamentos

#### Scenario: Impedir marcar falta em agendamento futuro
- **WHEN** um `OWNER` ou `ADMIN` tenta atualizar o status de um agendamento cujo horário de início (`startsAt`) é posterior ao momento atual para `NO_SHOW`
- **THEN** a interface não oferece a ação `Faltou` para agendamentos futuros e a API rejeita a transição com `400 Bad Request` e mensagem clara em português orientando a utilizar o cancelamento

#### Scenario: Permitir marcar falta quando o horário de início já chegou
- **WHEN** um `OWNER` ou `ADMIN` marca `Faltou` (`NO_SHOW`) em um agendamento cujo `startsAt <= agora`
- **THEN** o status muda para `NO_SHOW`, o registro permanece no histórico e o horário fica liberado para novos agendamentos

#### Scenario: Remarcar a partir de agendamento cancelado ou com falta gera novo card
- **WHEN** um `OWNER` ou `ADMIN` aciona `"Remarcar em novo horário"` em um agendamento com status `CANCELLED` ou `NO_SHOW`
- **THEN** o formulário de criação abre pré-preenchido com o cliente, a duração e as observações do agendamento original; ao confirmar, um novo agendamento `SCHEDULED` é criado no novo horário enquanto o card original permanece intacto em seu horário de origem

#### Scenario: Isolamento multi-tenant do cliente no agendamento
- **WHEN** uma requisição tenta criar ou atualizar um agendamento referenciando um `customerId` inexistente ou pertencente a outra organização
- **THEN** a API rejeita a operação sem vazar dados de outros tenants

#### Scenario: Permissões de leitura para ACCOUNTANT e VIEWER
- **WHEN** um usuário com papel `ACCOUNTANT` ou `VIEWER` acessa a Agenda
- **THEN** pode visualizar calendário, detalhes de agendamentos e horários livres, sem exibir ações de criação/edição/cancelamento de agendamentos ou gestão de disponibilidade

### Requirement: Experiência de calendário web responsiva (Desktop e Mobile Web)
A aplicação web SHALL disponibilizar `/appointments` adaptado ao viewport (visão padrão semanal no desktop `>= 900px` com `Dia`, `Mês`, `Lista` e Drawer lateral; visão diária no mobile `< 900px` com fita de 7 dias, `Lista`, diálogos `fullScreen` e entrada no menu `Mais`). Os cards em `Semana`, `Dia` e `Lista` SHALL exibir barra lateral esquerda semântica por status, com estilo contido para inativos, mantendo slots sem agendamento ativo clicáveis para novos agendamentos.

#### Scenario: Operação no desktop com empty state orientado
- **WHEN** um `OWNER` acessa `/appointments` pela primeira vez sem expediente configurado
- **THEN** a tela apresenta um estado inicial claro convidando a configurar o horário de atendimento antes ou durante o primeiro agendamento, sem bloquear a compreensão da grade

#### Scenario: Acesso pelo navegador mobile sem overflow horizontal
- **WHEN** o usuário acessa `/appointments` em viewport mobile (`390x844` ou `360x800`)
- **THEN** a tela exibe a visão de Dia com fita de 7 dias, inputs com fonte mínima de `16px`, diálogos em modo `fullScreen` com rodapé fixo, sem overflow horizontal e preservando a barra de navegação inferior do `mobile-web-shell`

#### Scenario: Agendar novo atendimento em horário que contém card cancelado ou com falta
- **WHEN** um horário na visão `Semana` ou `Dia` contém apenas agendamentos `CANCELLED` ou `NO_SHOW` (nenhum agendamento ativo)
- **THEN** o usuário `OWNER` ou `ADMIN` consegue acionar a criação de um novo agendamento diretamente naquela célula/faixa, e o novo card ativo convive visualmente acima ou ao lado do registro inativo preservado

#### Scenario: Identificação rápida de status pela barra lateral esquerda do card
- **WHEN** o usuário visualiza agendamentos nas visões `Semana`, `Dia` ou `Lista` nos temas claro ou escuro
- **THEN** cada card apresenta uma barra lateral esquerda discreta na cor correspondente ao seu status, preservando legibilidade, contraste e destaque visual do item selecionado
