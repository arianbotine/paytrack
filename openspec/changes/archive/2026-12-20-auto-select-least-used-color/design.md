# Design

## Context

Veja `proposal.md` para a motivação. Hoje existem quatro paletas hardcoded distintas no monorepo:
- `frontend/src/features/categories/pages/CategoriesPage.tsx` (10 cores Material)
- `frontend/src/features/tags/pages/TagsPage.tsx` (15 cores Material)
- `frontend/src/shared/components/QuickCreateCategory.tsx` (8 cores Tailwind)
- `frontend/src/shared/components/QuickCreateTag.tsx` e `mobile/src/shared/components/CreateColoredEntitySheet.tsx` (8 cores Tailwind)

Todos inicializam o estado do formulário no primeiro item da lista (`[0]`). No backend, `CategoriesService` e `TagsService` delegam `create()` diretamente ao `BaseEntityService`, caindo nos defaults estáticos do Prisma (`#6B7280` e `#3B82F6`) quando `color` é omitido. No Mobile, `useCategories(type)` consulta `/categories?type=${type}`, embora `bff-mobile` já aceite `GET /categories` sem `type`.

## Goals / Non-Goals

**Goals:**
- Definir uma paleta canônica única de 16 cores hexadecimais em maiúsculas (`#RRGGBB`) com bom contraste visual.
- Disponibilizar função pura e testável `pickLeastUsedColor(usedColors, palette, rng?)` nos três pacotes (`backend`, `frontend`, `mobile`).
- Garantir abertura instantânea dos modais/sheets sem novas rotas no backend ou no `bff-mobile`, utilizando dados em cache do React Query.
- Garantir que `CategoriesService.create` e `TagsService.create` apliquem a mesma regra quando `color` não for enviado.

**Non-Goals:**
- Criar um pacote compartilhado novo no monorepo apenas para 16 strings e uma função pura de ~20 linhas.
- Adicionar color picker livre (hex customizado) além da paleta canônica.
- Alterar a cor de categorias/tags já existentes no banco ou ao editá-las.
- Alterar rotas ou DTOs do `bff-mobile`.

## Decisions

### 1. Paleta canônica de 16 cores
Escolhemos 16 cores distintas baseadas em tons Tailwind 500/600 em maiúsculas (incluindo todas as cores atuais de `QuickCreateCategory`, `QuickCreateTag` e Mobile para continuidade visual):

```ts
export const ENTITY_COLOR_PALETTE = [
  '#3B82F6', // Azul
  '#10B981', // Esmeralda
  '#F59E0B', // Âmbar
  '#EF4444', // Vermelho
  '#8B5CF6', // Violeta
  '#EC4899', // Rosa
  '#06B6D4', // Ciano
  '#84CC16', // Lima
  '#F97316', // Laranja
  '#6366F1', // Índigo
  '#14B8A6', // Turquesa
  '#D946EF', // Fúcsia
  '#E11D48', // Carmesim
  '#0EA5E9', // Celeste
  '#65A30D', // Oliva
  '#64748B', // Ardósia
] as const;
```

*Alternativa considerada:* Manter paletas separadas por tela ou manter a paleta Material de 10 cores. Rejeitada porque causa divergência entre criação rápida/mobile e páginas completas, e 10 cores repetem rápido em organizações ativas.

### 2. Algoritmo `pickLeastUsedColor` com desempate aleatório
- Normaliza cada cor usada com `trim().toUpperCase()`.
- Conta ocorrências apenas para cores presentes na `ENTITY_COLOR_PALETTE` (inicializando todas com `0`).
- Identifica o valor mínimo `minCount` entre as cores da paleta e filtra todas as candidatas com `count === minCount`.
- Escolhe uma candidata usando `Math.floor(rng() * candidates.length)` (com `rng = Math.random` por padrão, injetável para testes unitários determinísticos).
- Nos componentes UI, o cálculo é executado **uma única vez ao abrir o modal/sheet** (ou quando a lista carregar inicialmente caso o usuário ainda não tenha tocado no seletor), evitando trocas de cor durante a digitação.

*Alternativa considerada:* Ordem fixa da paleta no desempate. Rejeitada para dar mais variedade entre organizações desde a primeira criação.

### 3. Arquitetura híbrida (Client-side na UI + Fallback no Backend)
- **Web (`frontend/`):**
  - `CategoriesPage.tsx`: mantém uma query dedicada (ou lê `['categories', 'ALL']`) com todas as categorias ativas da organização para calcular a pré-seleção independentemente do `typeFilter` atual.
  - `TagsPage.tsx`: usa os dados da própria query `['tags']`.
  - `QuickCreateCategory.tsx` e `QuickCreateTag.tsx`: leem/consultam a lista completa da entidade (`['categories', 'ALL']` / `['tags']`) via React Query e passam a cor sugerida inicial para `QuickCreateColoredEntity`.
- **Mobile (`mobile/`):**
  - Adiciona `useAllCategories()` (ou permite `type?: CategoryType` opcional em `useCategories`, usando `GET /categories` quando omitido, já suportado pelo `bff-mobile`) e passa as cores usadas para `CreateCategorySheet` / `CreateTagSheet` → `CreateColoredEntitySheet` via prop `initialColor`.
  - Também invalida `['categories']` com prefixo (ou ambas as keys) ao criar categoria, mantendo os caches sincronizados.
- **Backend (`backend/`):**
  - `CategoriesService.create` sobrescreve `BaseEntityService.create`: se `!createDto.color?.trim()`, consulta as cores das categorias ativas da `organizationId` e aplica `pickLeastUsedColor`.
  - `TagsService.create` sobrescreve `BaseEntityService.create`: se `!createDto.color?.trim()`, consulta as cores das tags da `organizationId` e aplica `pickLeastUsedColor`.

*Alternativa considerada:* Endpoint dedicado `GET /categories/suggested-color` e `GET /tags/suggested-color` no backend + BFF. Rejeitada por adicionar latência/estado de loading na abertura do modal e superfície extra no BFF sem ganho prático, já que as listagens já estão em cache no cliente.

## Risks / Trade-offs

- **Duplicação da constante da paleta em 3 pacotes (`backend`, `frontend`, `mobile`)** → Mitigado mantendo a mesma lista ordenada de 16 hexadecimais em arquivos dedicados (`entity-colors.ts` / `entityColors.ts`) com cobertura de testes unitários e comentário TSDoc referenciando a paleta canônica.
- **Cache de categorias ainda carregando ao abrir Quick Create / Mobile Sheet** → Mitigado pré-selecionando uma cor válida da paleta imediatamente e aplicando a cor recalculada quando a query terminar *apenas* se o usuário ainda não tiver clicado manualmente em uma cor (`hasUserSelectedColor` ref/state).
