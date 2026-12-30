## ADDED Requirements

### Requirement: Indicador visual de momento atual nas visões temporais da Agenda
A Agenda web SHALL exibir um indicador visual de momento atual ("Agora") atualizado periodicamente no fuso horário da organização nas visões `Semana` (restrito à coluna de hoje), `Dia` (desktop e mobile web) e `Lista` (como divisor entre passados e próximos), mantendo contraste WCAG 2.1 AA, `pointer-events: none` e omissão limpa fora da faixa horária visível (`07:00–20:59`).

#### Scenario: Visualizar linha do momento atual na visão Semana
- **WHEN** um usuário visualiza a visão `Semana` contendo o dia atual e o horário atual está entre `07:00` e `20:59`
- **THEN** a interface exibe uma linha horizontal semântica (`error.main`) apenas na coluna do dia atual na altura proporcional ao minuto corrente, acompanhada de um marcador circular inicial e pílula `HH:mm` em dígitos tabulares na régua de horários

#### Scenario: Visualizar linha do momento atual na visão Dia (desktop e mobile web)
- **WHEN** um usuário visualiza o dia atual na visão `Dia` (desktop ou mobile web) dentro da faixa `07:00–20:59`
- **THEN** a interface exibe a linha horizontal do momento atual atravessando a timeline e a pílula `HH:mm` na régua lateral, sem bloquear cliques em cards ou slots adjacentes

#### Scenario: Visualizar divisor de momento atual na visão Lista
- **WHEN** um usuário visualiza a visão `Lista` em um período que contém o dia atual com agendamentos antes e/ou depois do momento corrente
- **THEN** a interface exibe um divisor discreto `Agora • HH:mm` na posição cronológica correta separando agendamentos passados dos próximos

#### Scenario: Ocultar indicador fora da faixa horária ou em períodos sem hoje
- **WHEN** o usuário navega para uma semana/dia que não inclui hoje, acessa a visão `Mês` ou o horário atual está fora de `07:00–20:59`
- **THEN** o indicador de linha de momento atual não é renderizado, evitando marcadores fixos artificiais nas bordas da grade

### Requirement: Frequências semanal, quinzenal e mensal em séries recorrentes de agendamentos
O sistema SHALL permitir que usuários `OWNER` e `ADMIN` configurem a frequência de uma série recorrente como `WEEKLY` (semanal, padrão), `BIWEEKLY` (quinzenal — semana sim, semana não nos dias da semana selecionados a partir da semana de `startDate`) ou `MONTHLY` (mensal, por dia fixo do mês ou por posição do dia da semana no mês derivada de `startDate`), mantendo prévia de conflitos, extensão e teto seguro de `100` sessões por operação.

#### Scenario: Criar série quinzenal (semana sim, semana não) por dias da semana
- **WHEN** um `OWNER` ou `ADMIN` cria uma série com frequência `BIWEEKLY`, `startDate` em uma semana base, dias `Terça` e `Quinta`, horário `14:00` e `6` sessões
- **THEN** o sistema gera ocorrências apenas nas semanas pares em relação à semana de `startDate` (pulando semanas alternadas) nos dias `Terça` e `Quinta`, respeitando detecção de conflitos, compensação e extensão futura

#### Scenario: Criar série mensal por dia fixo do mês com ajuste em meses curtos
- **WHEN** um `OWNER` ou `ADMIN` seleciona frequência `MONTHLY` com modo `DAY_OF_MONTH` a partir de `31/01` para `4` sessões
- **THEN** o sistema gera ocorrências no dia `31` dos meses que o possuem e ajusta automaticamente para o último dia do mês em meses mais curtos (ex.: `28/02` ou `29/02`, `30/04`), exibindo todas as datas na prévia antes da confirmação

#### Scenario: Criar série mensal por posição do dia da semana no mês
- **WHEN** um `OWNER` ou `ADMIN` seleciona frequência `MONTHLY` com modo `NTH_WEEKDAY_OF_MONTH` a partir de uma data que corresponde à `3ª terça-feira` do mês
- **THEN** o sistema gera ocorrências sempre na `3ª terça-feira` de cada mês subsequente (ou na última ocorrência daquele dia da semana quando a data inicial for a 5ª ocorrência), exibindo o resumo legível na prévia e no Drawer de detalhes

#### Scenario: Estender série quinzenal ou mensal preservando a regra original
- **WHEN** um `OWNER` ou `ADMIN` aciona `"Estender série"` em uma série `BIWEEKLY` ou `MONTHLY`
- **THEN** o sistema calcula a prévia e materializa as novas sessões mantendo a frequência, paridade de semana (no quinzenal) ou regra mensal original e a numeração sequencial da série

#### Scenario: Exibir resumo da frequência configurada no Drawer de detalhes
- **WHEN** um usuário abre o Drawer de detalhes de um agendamento pertencente a uma série `WEEKLY`, `BIWEEKLY` ou `MONTHLY`
- **THEN** o bloco de série exibe claramente a frequência e regra (ex.: `"Quinzenal • Ter, Qui • 14:00"` ou `"Mensal • Todo dia 15 • 10:00"` / `"Mensal • Toda 3ª ter • 10:00"`)
