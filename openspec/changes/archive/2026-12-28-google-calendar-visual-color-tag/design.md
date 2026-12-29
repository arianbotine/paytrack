# Design

## Context

A integração do Google Calendar no PayTrack (ver `proposal.md` para motivação) opera estritamente com o escopo `https://www.googleapis.com/auth/calendar.app.created`, persistindo a conexão pessoal por usuário em `UserGoogleCalendarConnection` (`userId` único). No frontend web, o estado da conexão é compartilhado por todo o app via TanStack Query (`useGoogleCalendarIntegration`, chave `GOOGLE_CALENDAR_STATUS_KEY`, `staleTime: 30_000`) e atualizado instantaneamente em `useUpdateGoogleCalendarPreferences` via `queryClient.setQueryData`.

As superfícies web que exibem ou operam sobre a integração são:
- `frontend/src/features/integrations/components/GoogleCalendarCard.tsx` (página `/integrations`, desktop e mobile web)
- `frontend/src/features/integrations/components/AccountCalendarBadge.tsx` (linhas da tabela desktop e cards mobile web em `AccountsTable.tsx`)
- `frontend/src/features/integrations/components/InstallmentCalendarBadge.tsx` (parcelas expandidas em `AccountsTable.tsx`, `RecurrenceGroupRow.tsx` e `MobileInstallmentCard.tsx`)
- `frontend/src/features/integrations/components/CalendarReminderSection.tsx` (formulário de criação de contas)
- `frontend/src/features/integrations/components/AddAccountCalendarReminderDialog.tsx` (adesão individual e em lote)
- `frontend/src/features/integrations/components/SubscribeRecurrenceCalendarDialog.tsx` (inscrição em recorrências)

## Goals / Non-Goals

**Goals:**
- Persistir `calendarColor` (hex de 7 caracteres da paleta oficial de 24 cores de agenda do Google Calendar ou `null`) em `UserGoogleCalendarConnection` com validação no backend e migração Prisma versionada.
- Oferecer experiência de seleção de cor em `/integrations` seguindo os princípios do modo **Operate** (`impeccable`): inline/expansível, sem modal desnecessário, microcopy honesta sobre não alterar a cor no Google, prévia ao vivo e ergonomia mobile web (`>= 44px`).
- Propagar a identidade visual para todos os badges e referências à agenda na aplicação web (desktop + mobile web) sem requisições HTTP adicionais e garantindo contraste WCAG AA mesmo para tons claros.

**Non-Goals:**
- Alterar escopos OAuth ou consultar/escrever cores na Google Calendar API (`calendarList.patch` / `colors.get`).
- Alterar o aplicativo nativo `mobile/` (Expo / React Native).
- Permitir cores arbitrárias fora da paleta de 24 cores do Google Calendar.
- Substituir cores semânticas de erro/aviso (`FAILED` e `REAUTH_REQUIRED`) pela cor escolhida pelo usuário.

## Decisions

### 1. Paleta canônica das 24 cores de agenda do Google Calendar (Material)
- **Decisão:** Adotar a paleta oficial de 24 cores de agenda exibida na interface atual (Material) do Google Calendar, normalizada em hex maiúsculo `#RRGGBB` com nomes em português no frontend:
  1. `#D50000` Tomate · 2. `#E67C73` Flamingo · 3. `#F4511E` Tangerina · 4. `#F6BF26` Banana · 5. `#33B679` Sálvia · 6. `#0B8043` Manjericão
  7. `#039BE5` Pavão · 8. `#3F51B5` Mirtilo · 9. `#7986CB` Lavanda · 10. `#8E24AA` Uva · 11. `#616161` Grafite · 12. `#AD1457` Beterraba
  13. `#D81B60` Flor de cerejeira · 14. `#EF6C00` Abóbora · 15. `#F09300` Manga · 16. `#E4C441` Cidra · 17. `#C0CA33` Abacate · 18. `#7CB342` Pistache
  19. `#009688` Eucalipto · 20. `#4285F4` Cobalto · 21. `#B39DDB` Glicínia · 22. `#9E69AF` Ametista · 23. `#A79B8E` Bétula · 24. `#795548` Cacau
- **Racional:** Espelha exatamente as 24 opções do menu `⋮` de agenda do Google Calendar Web, facilitando reconhecimento imediato.
- **Alternativas consideradas:**
  - *Paleta de 11–12 cores de evento:* mais compacta, mas omite tons populares de agenda (Cacau, Eucalipto, Cobalto, Beterraba, Abóbora).
  - *Input `<input type="color">` livre:* quebra a familiaridade com o Google Calendar e aumenta a complexidade visual sem ganho funcional.
- **Sincronia backend/frontend:** Manter constante compartilhável da lista de hexes permitidos no backend (`GOOGLE_CALENDAR_COLOR_PALETTE` em `google-calendar.dto.ts` ou módulo de constantes) e espelhada no frontend com metadados de exibição (`id`, `hex`, `label`) em `frontend/src/features/integrations/utils/googleCalendarColors.ts`.

### 2. Persistência em `UserGoogleCalendarConnection` e contrato de API
- **Decisão:** Adicionar `calendarColor String? @map("calendar_color") @db.VarChar(7)` em `UserGoogleCalendarConnection`.
  - `GET /integrations/google-calendar/status` retorna `calendarColor: string | null` (sempre `null` quando `DISCONNECTED`).
  - `PATCH /integrations/google-calendar/preferences` aceita `calendarColor?: string | null`:
    - `undefined` → não altera o valor atual;
    - `null` ou string vazia normalizada para `null` → remove a cor personalizada ("Padrão do sistema");
    - string válida na paleta (case-insensitive na entrada, normalizada para `#RRGGBB` maiúsculo) → persiste;
    - qualquer outro valor → `400 Bad Request` em português.
  - Nenhuma chamada remota à Google Calendar API ocorre ao alterar `calendarColor`.
- **Alternativa considerada:** `localStorage` no navegador. Descartada porque o usuário alterna entre desktop e mobile web, e todas as demais preferências pessoais da agenda já vivem em `UserGoogleCalendarConnection`.

### 3. Posicionamento e UX do seletor em `GoogleCalendarCard` (`impeccable`)
- **Decisão:**
  - Manter o estado `DISCONNECTED` intacto (onboarding 1 clique; a agenda ainda não existe no Google para o usuário ter definido cor lá).
  - No estado conectado (`ACTIVE` / `REAUTH_REQUIRED`), evoluir a linha `"Agenda usada: [Chip]"` para um **bloco de identidade da agenda** dentro do mesmo `<form>` de preferências, exibindo:
    - Marcador colorido atual + nome da agenda + nome da cor (ou `"Padrão do sistema"`).
    - Botão discreto `"Alterar cor"` que expande inline (`Collapse`) o componente `GoogleCalendarColorPicker`.
  - Dentro do seletor expandido:
    - Microcopy direta: *"Espelhe a cor que você usa nesta agenda no Google Calendar. A escolha é apenas visual no PayTrack e não altera sua agenda no Google."*
    - Grade de 24 swatches (6 colunas no desktop, grade flexível com botões de `44×44px` no mobile web — círculo interno visual de `26–28px` dentro de área clicável `44px`, com indicador de seleção acessível via `aria-pressed` + anel de foco + ícone de check com contraste dinâmico).
    - Botão explícito **"Padrão do sistema"** para voltar a `null`.
    - **Prévia ao vivo** mostrando lado a lado como o badge aparece no desktop e no mobile web.
  - Salvamento integrado ao botão **"Salvar alterações"** do card (`isDirty` considera `calendarColor !== (data.calendarColor ?? null)`), mantendo comportamento consistente com `calendarName` e demais preferências.
- **Alternativa considerada:** Auto-save imediato ao clicar em cada cor. Descartada porque mistura dois modelos mentais de salvamento no mesmo card e gera requisições desnecessárias enquanto o usuário testa cores na prévia.

### 4. Estratégia visual e acessibilidade (WCAG AA) nos badges e diálogos
- **Decisão:**
  - **Nunca** aplicar a cor escolhida diretamente em texto fino sobre fundo branco (tons como Banana `#F6BF26`, Cidra `#E4C441` e Glicínia `#B39DDB` falham contraste WCAG AA).
  - **Desktop (`AccountCalendarBadge` e `InstallmentCalendarBadge`):**
    - Quando `calendarColor` estiver definida e o estado for `SYNCED` ou `partial`, renderizar um marcador compacto composto por um container pill/badge neutro suave (ou ícone `EventAvailableIcon` neutro + dot sólido de `8–9px` com a cor escolhida e borda sutil `1px solid rgba(0,0,0,0.16)`), diferenciando `partial` por indicador visual discreto e mantendo o tooltip com o nome da agenda (ex.: `"PayTrack — Vencimentos (3 parcelas)"`).
    - Quando `calendarColor` for `null`, manter exatamente o ícone `success.main` / `info.main` atual.
  - **Mobile Web (`AccountCalendarBadge` e `InstallmentCalendarBadge`):**
    - Quando `calendarColor` estiver definida e o estado for `SYNCED` ou `partial`, o `Chip` `"Na agenda"` / `"Parcial"` exibe o **dot sólido colorido** à esquerda, texto em `text.primary` (alto contraste garantido), fundo com tinte suave (`alpha(calendarColor, 0.12)`) e borda (`alpha(calendarColor, 0.45)`).
  - **Estados de atenção (`REAUTH_REQUIRED`, `FAILED`, `PENDING`):** permanecem inalterados (âmbar, vermelho, neutro desabilitado) independentemente de `calendarColor`.
  - **Referências em diálogos/formulários:** criar um micro-componente `CalendarColorDot` reutilizado em `GoogleCalendarCard`, `CalendarReminderSection`, `AddAccountCalendarReminderDialog` e `SubscribeRecurrenceCalendarDialog` ao lado do nome da agenda.
  - **Leitura de estado sem prop-drilling excessivo:** `AccountCalendarBadge` e `InstallmentCalendarBadge` podem ler `calendarColor` e `calendarName` via `useGoogleCalendarIntegration()` (já em cache global do TanStack Query na página de contas) e aceitar props opcionais `calendarColor` / `calendarName` para permitir a prévia ao vivo em `/integrations` e facilitar testes unitários isolados.

## Risks / Trade-offs

- **Usuário achar que a cor sincroniza com o Google Calendar** → Mitigação: microcopy explícita no seletor ("apenas visual no PayTrack e não altera sua agenda no Google") e ausência de termos como "sincronizar cor".
- **Contraste insuficiente em cores claras da paleta (Banana, Cidra, Glicínia, Bétula)** → Mitigação: cor aplicada exclusivamente em dot sólido com borda sutil e tinte leve de fundo (`<= 12%`), mantendo texto e ícones principais em `text.primary` / contraste >= 4.5:1; ícone de check no swatch selecionado calculado por luminância relativa (branco em tons escuros, escuro em tons claros).
- **Duplicação da lista de 24 cores entre backend e frontend** → Mitigação: cobrir a validação da paleta em testes unitários do backend e frontend, mantendo a lista canônica explícita e enxuta em um único arquivo por pacote.

## Migration Plan

1. Adicionar coluna nullable `calendar_color VARCHAR(7)` em `user_google_calendar_connections` via `prisma migrate dev` (migração aditiva, zero downtime, sem impacto em registros existentes que assumem `NULL`).
2. Fazer deploy do backend (retrocompatível: clientes antigos ignoram `calendarColor` na resposta e não enviam o campo no `PATCH`).
3. Fazer deploy do frontend web.
4. **Rollback:** reverter frontend e, se necessário, dropar a coluna `calendar_color` em migração futura sem perda de dados financeiros ou vínculos de lembrete.
