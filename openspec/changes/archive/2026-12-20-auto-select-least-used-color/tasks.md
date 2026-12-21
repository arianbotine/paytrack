# Tasks

## 1. Backend: Paleta canônica e fallback na criação

- [x] 1.1 Criar utilitário `backend/src/shared/utils/entity-colors.ts` com `ENTITY_COLOR_PALETTE` (16 cores canônicas em maiúsculas) e `pickLeastUsedColor(usedColors, palette?, rng?)`, acompanhado de testes unitários em `backend/src/shared/utils/entity-colors.spec.ts` cobrindo paleta vazia, cores nunca usadas, repetição com menor contagem, normalização case-insensitive, cores legadas fora da paleta e desempate aleatório com `rng` determinístico; verificar com `cd backend && npm test -- entity-colors.spec.ts`
- [x] 1.2 Sobrescrever `create()` em `backend/src/modules/categories/categories.service.ts` e `backend/src/modules/tags/tags.service.ts` para aplicar `pickLeastUsedColor` sobre as cores já utilizadas pela organização autenticada (categorias ativas em `CategoriesService`; todas as tags em `TagsService`) somente quando `createDto.color` for omitido ou vazio, adicionando testes unitários para ambos os serviços; verificar com `cd backend && npm test -- categories.service.spec.ts tags.service.spec.ts` e `cd backend && npm run build`

## 2. Frontend Web: Paleta unificada e pré-seleção nos fluxos de criação

- [x] 2.1 Criar utilitário `frontend/src/shared/utils/entityColors.ts` com `ENTITY_COLOR_PALETTE` (mesmas 16 cores canônicas) e `pickLeastUsedColor(usedColors, palette?, rng?)`, com testes unitários cobrindo seleção sem uso, repetição mínima, case-insensitive e cores legadas; verificar executando os testes do frontend ou `cd frontend && npm run build`
- [x] 2.2 Atualizar `frontend/src/features/categories/pages/CategoriesPage.tsx` e `frontend/src/features/tags/pages/TagsPage.tsx` para usar `ENTITY_COLOR_PALETTE`, calcular a cor pré-selecionada ao abrir o diálogo em modo de criação (usando todas as categorias ativas da organização em `CategoriesPage`, independente do `typeFilter`, e todas as tags em `TagsPage`) e preservar a cor existente em modo de edição; verificar com `cd frontend && npm run build`
- [x] 2.3 Atualizar `frontend/src/shared/components/QuickCreateColoredEntity.tsx`, `frontend/src/shared/components/QuickCreateCategory.tsx` e `frontend/src/shared/components/QuickCreateTag.tsx` para usar `ENTITY_COLOR_PALETTE` e pré-selecionar a cor menos usada da organização ao abrir o modal (atualizando se a query concluir antes de o usuário clicar manualmente em uma cor, sem sobrescrever escolha manual); verificar com `cd frontend && npm run build`

## 3. Mobile: Paleta unificada e pré-seleção nos sheets de criação

- [x] 3.1 Criar utilitário `mobile/src/lib/entity-colors.ts` com `ENTITY_COLOR_PALETTE` (mesmas 16 cores canônicas com rótulos acessíveis) e `pickLeastUsedColor(usedColors, palette?, rng?)`; verificar com `cd mobile && npm run ts:check`
- [x] 3.2 Atualizar `mobile/src/features/categories/use-categories.ts` para suportar consulta de todas as categorias da organização (`useAllCategories` ou `type` opcional em `GET /categories`, invalidando o prefixo `['categories']` ao criar) e integrar a pré-seleção da cor menos usada em `mobile/src/shared/components/CreateColoredEntitySheet.tsx`, `mobile/src/features/categories/components/CreateCategorySheet.tsx` e `mobile/src/shared/components/CreateTagSheet.tsx` (sem sobrescrever escolha manual do usuário); verificar com `cd mobile && npm run ts:check && npm run lint`

## 4. Validação final e consistência entre pacotes

- [x] 4.1 Conferir que a lista ordenada de 16 hexadecimais em `backend/src/shared/utils/entity-colors.ts`, `frontend/src/shared/utils/entityColors.ts` e `mobile/src/lib/entity-colors.ts` é idêntica, e executar as validações de build/tipos dos pacotes alterados (`backend`, `frontend`, `mobile`)
