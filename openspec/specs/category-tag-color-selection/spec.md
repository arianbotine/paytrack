# category-tag-color-selection Specification

## Purpose

Define o contrato comportamental para a paleta canônica de cores de categorias e tags e a pré-seleção automática da cor menos utilizada por organização e entidade nos fluxos de criação (Web, Mobile e API).

## Requirements

### Requirement: Paleta canônica unificada de cores
O sistema SHALL disponibilizar uma paleta canônica unificada de 16 cores hexadecimais distintas (`#RRGGBB` em maiúsculas) para todos os fluxos de criação e edição de categorias e tags no Web e no Mobile, bem como para o fallback no backend.

#### Scenario: Paleta consistente entre telas Web e Mobile
- **WHEN** o usuário abre o diálogo de criação de categoria em `CategoriesPage`, o modal `QuickCreateCategory`, o diálogo de criação de tag em `TagsPage`, o modal `QuickCreateTag` ou os sheets `CreateCategorySheet` e `CreateTagSheet` no Mobile
- **THEN** todos apresentam exatamente a mesma paleta canônica de 16 cores

### Requirement: Pré-seleção da cor menos usada na criação por organização e entidade
Ao abrir qualquer fluxo de criação de categoria ou tag, o sistema SHALL pré-selecionar automaticamente uma cor da paleta canônica que possua a menor contagem de uso dentro da organização autenticada para aquela entidade, priorizando cores nunca utilizadas (contagem `0`).

#### Scenario: Organização sem categorias ou tags existentes
- **WHEN** o usuário abre o fluxo de criação de categoria (ou tag) em uma organização sem registros daquela entidade
- **THEN** o sistema pré-seleciona uma cor sorteada aleatoriamente dentre todas as cores da paleta canônica

#### Scenario: Existência de cores ainda não utilizadas na organização
- **WHEN** uma organização já possui categorias com 3 cores distintas da paleta canônica e o usuário abre o fluxo de criação de uma nova categoria
- **THEN** o sistema pré-seleciona uma cor dentre as 13 cores restantes com contagem `0`, nunca repetindo uma das 3 já usadas enquanto houver cores não utilizadas

#### Scenario: Todas as cores da paleta já foram utilizadas pelo menos uma vez
- **WHEN** todas as 16 cores da paleta canônica já estão em uso em tags da organização, sendo 14 usadas uma vez e 2 usadas duas vezes, e o usuário abre o fluxo de criação de uma nova tag
- **THEN** o sistema pré-seleciona uma cor dentre as 14 cores com contagem mínima (`1`)

#### Scenario: Contagem isolada por entidade e por organização
- **WHEN** uma organização utiliza `#3B82F6` em uma tag, mas não em nenhuma categoria, ou outra organização utiliza `#3B82F6` em categorias
- **THEN** `#3B82F6` continua com contagem `0` ao pré-selecionar a cor de uma nova categoria da organização autenticada

#### Scenario: Contagem de categorias considera todas as categorias ativas independentemente do tipo
- **WHEN** a organização possui uma categoria ativa do tipo `RECEIVABLE` com a cor `#10B981` e o usuário abre o fluxo de criação de uma nova categoria do tipo `PAYABLE` (mesmo com filtro de listagem ativo para `PAYABLE`)
- **THEN** `#10B981` é contabilizada com uso `1` na seleção da cor sugerida

#### Scenario: Comparação case-insensitive e tolerância a cores legadas
- **WHEN** a organização possui registros com códigos hexadecimais em minúsculas (ex.: `#3b82f6`) ou cores legadas fora da paleta canônica
- **THEN** códigos em minúsculas são normalizados e contabilizados contra a cor correspondente da paleta canônica, e cores fora da paleta canônica são ignoradas sem erro na contagem

#### Scenario: Estabilidade durante a interação e liberdade de escolha do usuário
- **WHEN** o usuário abre o fluxo de criação de categoria ou tag e digita o nome ou seleciona manualmente outra cor da paleta
- **THEN** a cor pré-selecionada é sorteada uma única vez ao abrir o formulário (não muda enquanto o usuário digita) e o usuário pode alterar livremente para qualquer cor da paleta antes de confirmar

### Requirement: Preservação da cor existente no modo de edição
Ao abrir o fluxo de edição de uma categoria ou tag existente, o sistema SHALL manter selecionada a cor atual do registro, sem aplicar a lógica de pré-seleção automática.

#### Scenario: Edição de categoria ou tag existente
- **WHEN** o usuário abre o formulário de edição de uma categoria ou tag já cadastrada
- **THEN** a cor atualmente persistida no registro permanece selecionada no formulário, inclusive se for uma cor legada fora da paleta canônica

### Requirement: Fallback de cor menos usada na API de criação
Quando uma requisição `POST /categories` ou `POST /tags` for enviada sem o campo `color` (ausente, `null` ou vazio), o backend SHALL atribuir automaticamente uma cor da paleta canônica com a menor contagem de uso na organização autenticada para aquela entidade.

#### Scenario: Criação via API sem informar cor
- **WHEN** um cliente autenticado envia `POST /categories` ou `POST /tags` sem o campo `color`
- **THEN** o registro é criado com uma cor da paleta canônica de menor contagem de uso naquela organização

#### Scenario: Criação via API informando cor explícita
- **WHEN** um cliente autenticado envia `POST /categories` ou `POST /tags` com `color` preenchido
- **THEN** o backend persiste a cor informada sem sobrescrevê-la
