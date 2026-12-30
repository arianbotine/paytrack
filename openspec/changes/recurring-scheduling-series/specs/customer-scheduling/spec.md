## ADDED Requirements

### Requirement: Criação de séries recorrentes de agendamentos com término definido
O sistema SHALL permitir que usuários `OWNER` e `ADMIN` criem séries recorrentes de agendamentos vinculados a um cliente da organização ativa a partir do fluxo de `Novo agendamento`, mantendo `Atendimento único` como modo padrão e oferecendo o modo `Recorrente` sob demanda com seleção de dias da semana, horário de início, duração (`5` a `480` minutos) e regra de término definido (por quantidade de sessões ou até uma data limite, sujeita a teto máximo seguro de `100` sessões por operação).

#### Scenario: Preservar criação rápida de atendimento avulso como padrão
- **WHEN** um `OWNER` ou `ADMIN` abre `Novo agendamento` na Agenda
- **THEN** o formulário abre no modo `Atendimento único` sem exigir preenchimento de regras de recorrência, mantendo inalterado o fluxo avulso existente

#### Scenario: Criar série semanal em múltiplos dias da semana por quantidade de sessões
- **WHEN** um `OWNER` ou `ADMIN` seleciona o modo `Recorrente`, escolhe cliente, dias `Segunda`, `Quarta` e `Sexta`, horário `10:00`, duração `50` minutos e término por quantidade `12` sessões
- **THEN** a API cria uma série vinculada ao `organizationId` autenticado e materializa de forma atômica os `12` agendamentos com status `SCHEDULED` e índice sequencial de ocorrência (`1..12`), respeitando o fuso horário configurado da organização

#### Scenario: Criar série até uma data final respeitando o teto seguro
- **WHEN** um `OWNER` ou `ADMIN` tenta criar uma série recorrente cuja regra ultrapassa o limite máximo de `100` sessões ou informa data final anterior à data inicial
- **THEN** a API rejeita a criação com `400 Bad Request` e mensagem clara em português orientando a ajustar o período ou utilizar a ação de extensão posterior

#### Scenario: Permissões e isolamento multi-tenant na criação de série
- **WHEN** um usuário `ACCOUNTANT` ou `VIEWER` tenta criar uma série, ou uma requisição referencia um `customerId` de outra organização
- **THEN** a API rejeita a operação com `403 Forbidden` (para papel sem permissão) ou erro de validação sem vazar dados de outros tenants

### Requirement: Prévia e resolução de conflitos e bloqueios antes de confirmar a série
Antes de confirmar a criação ou extensão de uma série recorrente, o sistema SHALL disponibilizar uma prévia completa das datas candidatas classificando cada ocorrência em livre, conflito com agendamento ativo ou fora da disponibilidade/bloqueio, permitindo resolver exceções sem violar a proibição de sobreposição entre agendamentos ativos.

#### Scenario: Conflito com agendamento ativo na prévia da série
- **WHEN** um `OWNER` ou `ADMIN` solicita a prévia de uma série e uma ou mais datas colidem com agendamentos ativos (`SCHEDULED`, `CONFIRMED` ou `COMPLETED`) da organização
- **THEN** a prévia destaca claramente essas datas como conflito e impede salvar com sobreposição, oferecendo ao usuário pular as datas em conflito ou compensá-las gerando ocorrências equivalentes ao final da série (quando o término for por quantidade de sessões)

#### Scenario: Data sobre bloqueio ou fora do expediente na prévia da série
- **WHEN** uma data candidata da série recai sobre um bloqueio de não atendimento ou fora do expediente semanal configurado
- **THEN** a prévia sinaliza a exceção e permite ao usuário escolher entre pular a data ou confirmá-la explicitamente como encaixe (`isOverbook = true`)

#### Scenario: Revalidação atômica no momento da confirmação
- **WHEN** outro agendamento ativo é criado em paralelo entre a prévia e a confirmação da série
- **THEN** a API detecta o novo conflito dentro da transação de criação, não persiste criação parcial e retorna `409 Conflict` em português listando as datas conflitantes

### Requirement: Edição e cancelamento com escopo individual ou futuro na série
O sistema SHALL permitir que `OWNER` e `ADMIN` editem ou cancelem um agendamento pertencente a uma série escolhendo explicitamente o escopo `"Apenas esta sessão"` ou `"Esta e as próximas"`, preservando intactas todas as sessões anteriores e quaisquer sessões já concluídas (`COMPLETED`).

#### Scenario: Cancelar apenas uma sessão da série
- **WHEN** um `OWNER` ou `ADMIN` cancela uma sessão de uma série selecionando o escopo `"Apenas esta sessão"`
- **THEN** apenas aquele agendamento muda para `CANCELLED` (liberando seu horário imediatamente), enquanto as demais sessões da série permanecem inalteradas

#### Scenario: Cancelar esta e as próximas sessões da série
- **WHEN** um `OWNER` ou `ADMIN` cancela uma sessão selecionando `"Esta e as próximas"` com motivo opcional
- **THEN** todas as sessões da série com índice/data maior ou igual à selecionada que estejam ativas e não concluídas (`SCHEDULED` ou `CONFIRMED`) mudam para `CANCELLED`, mantendo intactas sessões anteriores e sessões `COMPLETED`

#### Scenario: Remarcar horário desta e das próximas sessões sem sobreposição
- **WHEN** um `OWNER` ou `ADMIN` altera o horário ou a duração selecionando `"Esta e as próximas"`
- **THEN** o sistema valida conflitos de horário para todas as sessões futuras afetadas antes de aplicar a atualização de forma atômica, rejeitando com `409 Conflict` em português caso alguma ocorrência colida com outro agendamento ativo

### Requirement: Extensão de série recorrente de agendamentos
O sistema SHALL permitir que `OWNER` e `ADMIN` estendam uma série recorrente existente a partir da sua última ocorrência, gerando novas sessões futuras com a mesma prévia de conflitos e limite seguro de `100` novas sessões por operação.

#### Scenario: Estender série próxima do término
- **WHEN** um `OWNER` ou `ADMIN` aciona `"Estender série"` no Drawer de detalhes de uma sessão recorrente e informa novas sessões (por quantidade ou nova data final)
- **THEN** o sistema gera a prévia a partir da data seguinte à última ocorrência da série usando os mesmos dias da semana, horário e duração, e ao confirmar adiciona as novas sessões mantendo a numeração sequencial da série

### Requirement: Apresentação visual de agendamentos recorrentes no calendário e no Drawer
Os cards de agendamentos pertencentes a uma série nas visões `Semana`, `Dia` e `Lista` (desktop e mobile web) SHALL exibir um indicador discreto de série/progresso (ex.: `3/12`) preservando a barra lateral semântica de status e a legibilidade, enquanto o Drawer de detalhes SHALL agrupar o resumo da regra da série, progresso e ação `"Estender série"`.

#### Scenario: Identificação discreta de série no card do calendário
- **WHEN** o usuário visualiza agendamentos recorrentes nas visões `Semana`, `Dia` ou `Lista` nos temas claro ou escuro
- **THEN** cada card recorrente exibe um marcador compacto identificando a série e sua posição (ex.: `3/12`), sem comprometer o contraste nem a visualização de agendamentos avulsos vizinhos

#### Scenario: Visualização do contexto da série no Drawer de detalhes
- **WHEN** o usuário abre o Drawer de detalhes de um agendamento pertencente a uma série
- **THEN** o Drawer exibe o resumo da recorrência (dias da semana, horário, progresso de sessões) e, para `OWNER` e `ADMIN`, disponibiliza a ação `"Estender série"` além das transições de status e ações com escopo
