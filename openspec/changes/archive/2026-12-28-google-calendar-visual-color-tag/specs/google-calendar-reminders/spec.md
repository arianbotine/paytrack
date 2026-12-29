## ADDED Requirements

### Requirement: Etiqueta visual de cor da agenda do Google Calendar
O sistema SHALL permitir que o usuário conectado configure manualmente uma cor da paleta de 24 cores de agenda do Google Calendar (ou mantenha o padrão do sistema) como etiqueta visual no PayTrack — sem alterar escopos OAuth (`calendar.app.created`) nem acessar cores na Google Calendar API — persistindo a preferência na conexão pessoal e refletindo-a nos indicadores e fluxos web (desktop e mobile web).

#### Scenario: Seleção da etiqueta visual de cor em `/integrations` com paleta de 24 cores e microcopy transparente
- **WHEN** um usuário conectado ao Google Calendar acessa `/integrations` (em desktop ou mobile web) e abre o seletor de cor no bloco de identidade da agenda
- **THEN** a interface exibe de forma inline/expansível (sem modal bloqueante) a grade das 24 cores oficiais de agenda do Google Calendar com rótulos acessíveis em português, a opção **"Padrão do sistema"** (sem cor personalizada), uma explicação clara de que a cor é apenas visual no PayTrack para espelhar a cor usada no Google Calendar (não alterando a agenda no Google) e uma prévia ao vivo dos indicadores desktop e mobile

#### Scenario: Persistência da cor escolhida sem chamadas à Google Calendar API
- **WHEN** o usuário conectado seleciona uma das 24 cores válidas da paleta (por exemplo, `#8E24AA` — Uva) ou restaura para o padrão (`null`) e salva as preferências em `/integrations`
- **THEN** o backend valida o valor contra a paleta canônica de 24 cores (normalizando hex maiúsculo ou aceitando `null`), persiste `calendarColor` em `UserGoogleCalendarConnection` sem realizar chamadas à Google Calendar API, retorna `calendarColor` no status da integração e atualiza imediatamente o cache no frontend web (desktop e mobile web)

#### Scenario: Rejeição de cor fora da paleta canônica do Google Calendar
- **WHEN** uma requisição de atualização de preferências envia um valor de `calendarColor` que não é `null` nem pertence às 24 cores válidas da paleta do Google Calendar
- **THEN** o backend rejeita a requisição com erro `400 Bad Request` e mensagem explicativa em português sem alterar a conexão persistida

#### Scenario: Identidade visual refletida nos indicadores de contas e parcelas sincronizadas preservando contraste e alertas
- **WHEN** o usuário possui `calendarColor` configurada e visualiza Contas a Pagar ou Contas a Receber (na tabela desktop, cards mobile web ou parcelas expandidas/recorrências)
- **THEN** os indicadores de contas e parcelas em estados saudáveis (`SYNCED` e integração parcial) exibem marcador visual sólido com a cor escolhida em recipiente de alto contraste (WCAG AA) e tooltip informando o nome da agenda configurada, enquanto estados de erro ou reconexão (`FAILED` e `REAUTH_REQUIRED`) mantêm intacta a semântica visual de alerta (vermelho e âmbar) sem serem mascarados pela cor da agenda

#### Scenario: Identidade visual refletida nos fluxos de criação e adesão a lembretes
- **WHEN** o usuário com `calendarColor` configurada interage com a seção de lembrete na criação de conta ou abre o diálogo de adicionar lembretes (individual, em lote ou inscrição em série recorrente)
- **THEN** a referência à agenda de destino exibe o marcador colorido ao lado do nome da agenda, reforçando a associação visual entre os eventos no Google Calendar e as contas no PayTrack

#### Scenario: Comportamento padrão preservado quando nenhuma cor personalizada está definida
- **WHEN** o usuário conectado não escolheu uma cor personalizada (`calendarColor: null`) ou restaurou para **"Padrão do sistema"**
- **THEN** todos os indicadores e fluxos do Google Calendar na aplicação web mantêm o comportamento visual padrão existente sem regressões

#### Scenario: Ergonomia mobile web no seletor da paleta
- **WHEN** um usuário conectado acessa `/integrations` em viewport mobile e abre o seletor de cor da agenda
- **THEN** os botões da paleta respeitam alvo tátil mínimo adequado (`>= 44px`), a grade se adapta sem overflow horizontal e a prévia ao vivo permanece legível antes de salvar as alterações
