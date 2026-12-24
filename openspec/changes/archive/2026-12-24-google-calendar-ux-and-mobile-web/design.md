# Design

## Context

Esta mudança revisa a experiência web (desktop e mobile web) da integração pessoal com o Google Calendar no `frontend/` (React + Vite + MUI + TanStack Query). Ver `proposal.md` para a motivação completa.

Restrições técnicas relevantes:
- A rota `/integrations` é o destino configurado no callback OAuth do backend (`GET /integrations/google-calendar/callback` redireciona para `/integrations?status=...`). Alterar a URL quebraria o callback sem benefício para o usuário.
- Todos os endpoints necessários já existem no backend (`status`, `connect-url`, `validate`, `preferences`, `disconnect`, `retry`, `schedule` individual e `batch`). Não há mudanças de banco nem de API.
- O aplicativo nativo (`mobile/`) está explicitamente fora de escopo; a adaptação cobre apenas a aplicação web acessada por dispositivos móveis (`theme.breakpoints.down('md')`), seguindo os contratos já estabelecidos em `openspec/specs/mobile-web-shell/spec.md`.

## Goals / Non-Goals

**Goals:**
- Tornar toda a jornada do Google Calendar compreensível para usuários financeiros não técnicos (sem jargões de engenharia/OAuth, controles visuais diretos e divulgação progressiva).
- Dar paridade funcional completa no mobile web — incluindo descoberta via menu `Mais`, modo de seleção múltipla em lote nos cards mobile, feedback sem dependência de hover/tooltip e diálogos `fullScreen` ergonômicos.
- Preservar integralmente a compatibilidade com a rota `/integrations`, com os endpoints atuais e com as garantias de resiliência e personalização da agenda.

**Non-Goals:**
- Alterações no aplicativo nativo Expo (`mobile/`) ou no `bff-mobile/`.
- Alterações de schema Prisma ou endpoints do `backend/`.
- Suporte a outros provedores de calendário (Outlook, Apple Calendar).

## Decisions

### 1. Nomenclatura orientada ao negócio preservando a rota `/integrations`
- **Decisão:** Exibir **`Google Calendar`** no menu lateral (sidebar desktop e drawer mobile `Mais`) e no menu do perfil, e **`Lembretes no Google Calendar`** como título da página (`PageHeader`) e `routeTitles['/integrations']`, mantendo a rota técnica `/integrations` inalterada.
- **Alternativas consideradas:**
  - Renomear a rota para `/google-calendar`: descartado porque exigiria alterar o redirecionamento do callback OAuth no backend e invalidaria links/testes existentes.
  - Manter `"Integrações"` no menu: descartado por ser termo técnico que dificulta a descoberta para o usuário final quando a única integração disponível é o Google Calendar.
- **Indicador de atenção no menu:** Usar `useGoogleCalendarIntegration()` com cache já existente (`staleTime: 30_000`) para exibir um ponto discreto de alerta (`warning.main`) no item de menu apenas quando `status === 'REAUTH_REQUIRED'`.

### 2. Simplificação da página `/integrations` em camadas (`Operate` + `Clarify`)
- **Decisão:**
  - **Estado `DISCONNECTED`:** Card limpo com preview ilustrativo realista de um evento no Google Calendar (ex.: `"PayTrack • Aluguel — R$ 2.500,00"`, `"Amanhã às 09:00 • Aviso 1 dia antes"`), duas linhas curtas de garantia de privacidade/sincronização, CTA principal **`Conectar com Google`** em 1 clique, e link discreto `"Personalizar nome da agenda"` que só expande o campo de nome sob demanda.
  - **Estado `ACTIVE` / `REAUTH_REQUIRED`:**
    - Cabeçalho calmo: status claro (`Conectado` + e-mail da conta Google e nome da agenda), sem `LinearProgress` intrusivo no topo nem botão `"Verificar conexão"` competindo com ações principais. A validação automática continua rodando silenciosamente ao montar a página e só exibe aviso quando houver recuperação relevante, erro transitório ou `REAUTH_REQUIRED`.
    - Bloco principal **"Como você quer ser avisado"**:
      1. Switch **"Lembrar automaticamente ao criar novas contas"** em destaque.
      2. **Horário padrão** (`TextField type="time"` com fonte `>= 16px` no mobile) + **Canal de alerta** como `ToggleButtonGroup` visual (`Notificação`, `E-mail`, `Ambos`) substituindo o dropdown `"Notificação (popup)"`.
      3. **Quando avisar antes do vencimento** (`ReminderOffsetsSelector` com chips claros e opção `"Personalizar"` recolhida).
    - Seção recolhível (`Accordion` / `Collapse` fechado por padrão) **"Opções avançadas"**:
      - **Nome da agenda** (editável, sincronizado com o Google).
      - **Fuso horário** com mapeamento humano em novo utilitário `frontend/src/features/integrations/utils/timeZoneLabels.ts` (ex.: `America/Sao_Paulo` -> `"Horário de Brasília (SP, RJ, MG, Sul, NE)"`, `America/Manaus` -> `"Horário de Manaus (AM, RO, RR, MT, MS)"`, `America/Cuiaba` -> `"Horário de Cuiabá (MT)"`, `America/Rio_Branco` -> `"Horário do Acre (AC)"`, `America/Noronha` -> `"Fernando de Noronha"`, mais fallback legível para qualquer fuso detectado pelo navegador).
      - Ações secundárias: **"Verificar conexão agora"** e **"Desconectar Google Calendar"**.
    - Salvamento explícito com barra/botão **"Salvar alterações"** visível/habilitado de forma clara quando `isDirty === true`, evitando gravações acidentais durante a troca de múltiplos chips de antecedência.
  - **Mensagens de erro OAuth:** Reescrever `ERROR_REASON_MESSAGES` em `IntegrationsPage.tsx` para linguagem natural sem jargões (`permissão offline`, `state inválido`).

### 3. Formulário de criação de conta compacto (`CalendarReminderSection`)
- **Decisão:** Quando o usuário está conectado e o lembrete está ativado na criação de conta, mostrar apenas o switch + resumo de 1 linha (`"Avisar 1 dia antes às 09:00"`) com botão discreto **`Alterar`** (que expande horário e `ReminderOffsetsSelector` sob demanda).
- **Racional:** Na grande maioria das criações, o usuário aceita o padrão já salvo em `/integrations`. Manter 7 chips + campo de hora sempre abertos inflava o diálogo de criação de conta (especialmente no celular).

### 4. Habilitação completa no Mobile Web (`Adapt`)
- **Seleção em lote nos cards mobile (`AccountsTable.tsx` + `BatchSelectionBar.tsx`):**
  - Para manter os cards limpos no uso cotidiano (conforme preferência do usuário: destaque à seleção em lote + atalho individual no `⋮`), adicionar um botão compacto **"Selecionar"** no cabeçalho da listagem mobile (visível quando `canRegisterPayment || isCalendarActive`).
  - Ao ativar o modo de seleção, cada card elegível exibe um `Checkbox` com área tátil `>= 44px` no cabeçalho (e tocar no checkbox alterna o item usando o mesmo `onToggleBatchSelect` do desktop). Um botão `"Concluir"` / `"Cancelar"` sai do modo de seleção e limpa itens selecionados.
  - Atualizar `BatchSelectionBar.tsx` para posicionar em `bottom: { xs: 'calc(68px + env(safe-area-inset-bottom))', md: 24 }`, evitando sobreposição com a `BottomNavigation` fixa (`60px`), com botões de altura mínima `44px`.
- **Feedback sem depender de hover (`AccountCalendarBadge.tsx` + `InstallmentCalendarBadge.tsx`):**
  - Em `isMobile` (ou via prop/breakpoint):
    - `AccountCalendarBadge` renderiza `Chip` compacto com texto legível (`Na agenda`, `Parcial`, `Erro`, `Reconectar`) em vez de ícone `16px` solto com `<Tooltip>`. Para `reauth_required`, o chip é clicável e navega para `/integrations`.
    - `InstallmentCalendarBadge` renderiza rótulo conciso de status e, quando `FAILED`, exibe botão tocável **"Reenviar"** com altura/largura mínima `44px` (em vez de `IconButton` minúsculo de `20px`). Quando `REAUTH_REQUIRED`, exibe ação tocável **"Reconectar"** que navega para `/integrations`.
- **Diálogos `fullScreen` no mobile (`AddAccountCalendarReminderDialog.tsx` e diálogo de desconexão em `GoogleCalendarCard.tsx`):**
  - Seguir exatamente o padrão `mobile-web-shell`: `fullScreen={isMobile}`, `borderRadius: 0` no mobile, cabeçalho fixo com título e `IconButton` fechar (`X`, `>= 44px`), corpo rolável, rodapé fixo com botões `>= 44px` + `paddingBottom: 'calc(12px + env(safe-area-inset-bottom))'`, e campos com fonte `>= 16px`.
  - No `AddAccountCalendarReminderDialog`, usar o mesmo seletor visual tocável (`Notificação`, `E-mail`, `Ambos`) para o canal de alerta.
- **Navegação sem `target="_blank"` no mobile:**
  - Em `CalendarReminderSection.tsx` e `AddAccountCalendarReminderDialog.tsx`, usar `useNavigate()` no mobile (navegação na mesma aba para `/integrations`), mantendo abertura direta sem quebrar o retorno do OAuth no navegador do celular.

## Risks / Trade-offs

- **Risco:** Usuário em mobile sair do formulário de criação de conta para conectar o Google Calendar na mesma aba perde o rascunho preenchido → **Mitigação:** Manter o aviso claro na ação de conectar antes de preencher (ex.: `"Conectar Google Calendar"` já aparece no estado inicial do formulário) e, no desktop, manter `target="_blank"` para preservar o modal aberto em outra aba.
- **Risco:** Modo de seleção em lote no mobile adicionar um toque extra para quem quer selecionar rápido → **Mitigação:** Botão `"Selecionar"` visível diretamente no topo da lista mobile (1 toque) evita checkboxes permanentes poluindo todos os cards e impede toques acidentais durante a rolagem.
- **Risco:** Testes E2E existentes que procuram pelo texto exato `"Integrações"` no menu ou `"Notificação (popup)"` podem precisar de atualização → **Mitigação:** Mapear e atualizar os seletores afetados nos testes E2E do frontend durante a etapa de implementação e validação.
