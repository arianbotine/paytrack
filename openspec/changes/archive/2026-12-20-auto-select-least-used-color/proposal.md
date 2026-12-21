# Proposal

## Why

Hoje todos os fluxos de criação de categorias e tags (páginas completas no Web, modais de criação rápida no Web e bottom sheets no Mobile) pré-selecionam sempre a primeira cor fixa da paleta, e cada ponto de entrada usa uma paleta diferente (quatro listas distintas espalhadas entre Web e Mobile). Como resultado, organizações acabam acumulando várias categorias e tags com a mesma cor padrão, reduzindo a clareza visual em listagens, chips e gráficos.

## What Changes

- Unificar as paletas divergentes de Web (`CategoriesPage`, `TagsPage`, `QuickCreateCategory`, `QuickCreateTag`) e Mobile (`CreateColoredEntitySheet`) em uma única paleta canônica de 16 cores distintas.
- Pré-selecionar automaticamente, ao abrir qualquer fluxo de criação de categoria ou tag, uma cor ainda não utilizada na organização — ou uma das cores com menor contagem de uso em caso de repetição — com desempate aleatório sorteado uma única vez ao abrir o formulário, mantendo total liberdade para o usuário escolher outra cor.
- Contabilizar o uso de cores de forma isolada por organização (`organizationId`) e por entidade: novas categorias consideram todas as categorias ativas da organização (independentemente de `PAYABLE`/`RECEIVABLE`) e novas tags consideram todas as tags da organização, com comparação case-insensitive de código hexadecimal.
- Preservar a cor atual ao editar uma categoria ou tag existente, sem sobrescrevê-la (inclusive para cores legadas fora da paleta canônica).
- Aplicar a mesma regra de seleção de cor menos usada como fallback no backend (`CategoriesService.create` e `TagsService.create`) quando uma requisição `POST /categories` ou `POST /tags` omitir `color`.

## Capabilities

### New Capabilities
- `category-tag-color-selection`: Paleta canônica unificada e pré-seleção automática da cor menos usada por organização/entidade na criação de categorias e tags (Web, Mobile e fallback de API).

### Modified Capabilities
<!-- Nenhuma capability existente tem alteração de requisitos de spec. -->

## Impact

- **Backend (`backend/`)**:
  - Utilitário compartilhado de paleta canônica e seleção de cor menos usada.
  - `CategoriesService` e `TagsService` com fallback de cor no `create` quando `color` não é informado.
  - Testes unitários para seleção de cor e criação nos serviços.
- **Frontend Web (`frontend/`)**:
  - Utilitário compartilhado de paleta canônica e seleção de cor menos usada.
  - `CategoriesPage.tsx`, `TagsPage.tsx`, `QuickCreateCategory.tsx`, `QuickCreateTag.tsx` e `QuickCreateColoredEntity.tsx` atualizados para usar a paleta canônica e pré-selecionar a cor menos usada.
- **Mobile (`mobile/`)**:
  - Utilitário compartilhado de paleta canônica e seleção de cor menos usada.
  - `CreateColoredEntitySheet.tsx`, `CreateCategorySheet.tsx`, `CreateTagSheet.tsx` e hook de categorias para garantir a lista completa de categorias da organização ao calcular a pré-seleção.
- **BFF Mobile (`bff-mobile/`)**:
  - Sem novas rotas necessárias (`GET /categories` já aceita consulta sem `type` e `GET /tags` já retorna todas as tags da organização).
