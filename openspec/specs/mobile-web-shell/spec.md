# mobile-web-shell Specification

## Purpose

Define o comportamento da casca mobile web da aplicação frontend, garantindo navegação alcançável pelo polegar, contexto visual da rota atual, suporte a áreas seguras de dispositivos móveis, ergonomia de campos de entrada e consistência visual para diálogos em tela cheia.

## Requirements

### Requirement: Navegação inferior mobile para destinos principais

Em viewports mobile (largura inferior a 900px), a aplicação SHALL exibir uma barra de navegação inferior fixa com acesso direto aos destinos operacionais principais (`Dashboard`, `Pagar`, `Receber`, `Pagamentos`) e um item `Mais` que abre o menu lateral existente com os demais módulos da organização.

#### Scenario: Troca direta entre fluxos financeiros principais no mobile
- **WHEN** o usuário autenticado acessa a aplicação em viewport mobile e toca em `Pagar`, `Receber`, `Pagamentos` ou `Dashboard` na barra inferior
- **THEN** a aplicação navega imediatamente para a rota correspondente e destaca o item ativo na barra inferior

#### Scenario: Acesso a módulos secundários pelo item Mais
- **WHEN** o usuário em viewport mobile toca em `Mais` na barra inferior
- **THEN** o menu lateral temporário é aberto exibindo os demais módulos disponíveis conforme o papel do usuário na organização

#### Scenario: Proteção de conteúdo contra sobreposição pela barra inferior e safe-area
- **WHEN** o usuário rola qualquer tela principal até o final em viewport mobile
- **THEN** o último elemento interativo permanece totalmente visível acima da barra inferior fixa, respeitando `env(safe-area-inset-bottom)`

### Requirement: Cabeçalho mobile contextual sem espaçamento morto

Em viewports mobile, o cabeçalho superior SHALL exibir o título correspondente à rota atual e alinhar o conteúdo principal diretamente abaixo da altura real da barra superior sem criar lacuna vertical artificial.

#### Scenario: Identificação da tela atual no cabeçalho mobile
- **WHEN** o usuário navega para `/payables`, `/receivables`, `/payments` ou `/dashboard` em viewport mobile
- **THEN** o cabeçalho superior exibe o nome correspondente da seção atual e mantém os controles de notificações, tema e perfil acessíveis

### Requirement: Prevenção de zoom automático em inputs e tokens de destaque válidos

Em viewports mobile, os campos de formulário SHALL utilizar tamanho de fonte mínimo de `16px` para impedir zoom automático no iOS Safari, e os estados de destaque semântico (`primary.lighter`, `success.lighter`, `error.lighter`, `warning.lighter`) SHALL resolver para cores válidas nos modos claro e escuro.

#### Scenario: Foco em campo de entrada no iOS Safari
- **WHEN** o usuário toca em qualquer campo de texto, valor monetário ou seletor em viewport mobile
- **THEN** o campo recebe foco com tamanho de fonte de pelo menos `16px`, sem provocar zoom automático da viewport

#### Scenario: Seleção visual de elementos destacados
- **WHEN** um filtro ativo, alerta de vencidas ou parcela selecionada utiliza o destaque `lighter`
- **THEN** a superfície exibe fundo semântico visível com contraste adequado tanto no tema claro quanto no tema escuro

### Requirement: Padrão de diálogo em tela cheia no mobile

Diálogos de formulário e visualização abertos em modo `fullScreen` no mobile SHALL ocupar 100% da viewport sem cantos arredondados, mantendo cabeçalho fixo com ação explícita de fechar (`X`), corpo rolável independente e rodapé de ações fixo na base da tela respeitando `safe-area`.

#### Scenario: Rolagem de diálogo longo em viewport mobile
- **WHEN** o usuário rola o conteúdo de um diálogo `fullScreen` com múltiplos campos ou lista extensa
- **THEN** o título com o botão fechar permanece fixo no topo e os botões principais de ação (`Cancelar` / ação primária com altura mínima de `44px`) permanecem fixos e acessíveis na parte inferior

### Requirement: Cobertura E2E Playwright da casca mobile

A suíte Playwright existente no projeto `mocked` (`frontend/e2e/specs/mocked/`) SHALL conter cenários automatizados em viewport mobile (`390x844` e `360x800`) validando a navegação inferior, a abertura do Drawer pelo item `Mais`, o título contextual no `AppBar`, o tamanho mínimo de fonte (`>= 16px`) em inputs e a ausência de overflow horizontal.

#### Scenario: Validação E2E da navegação inferior e título contextual no mobile
- **WHEN** o teste Playwright em viewport mobile autentica via `seedMockAuthSession` e navega entre `Dashboard`, `Pagar`, `Receber` e `Pagamentos` pela `BottomNavigation` e toca em `Mais`
- **THEN** cada rota atualiza a URL e o título contextual visível no `AppBar`, o toque em `Mais` abre o menu lateral temporário e não há overflow horizontal na viewport `360x800`

#### Scenario: Validação E2E de fonte anti-zoom em inputs mobile
- **WHEN** o teste Playwright em viewport mobile abre um formulário e inspeciona o `fontSize` computado de campos de texto/moeda/seletor
- **THEN** o `fontSize` computado é de pelo menos `16px`
