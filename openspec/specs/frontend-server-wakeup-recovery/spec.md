# frontend-server-wakeup-recovery Specification

## Purpose

Define o comportamento observável do frontend web do PayTrack durante indisponibilidade temporária por cold start do servidor backend (~50 segundos no Render) ou perda de conectividade do navegador, garantindo detecção proativa, recuperação automática sem recarregamento manual (F5), restauração correta de sessão/rotas e feedback visual claro e acessível.

## Requirements

### Requirement: Detecção proativa de servidor adormecido sem falsos positivos
O frontend web SHALL detectar proativamente quando o backend está em cold start tanto diante de respostas lentas em andamento quanto diante de falhas de rede ou gateway (`502`, `503`, `504` ou erro de rede), validando a disponibilidade real por meio do endpoint `/api/health` antes de acionar a tela de reconexão.

#### Scenario: Requisição pendente durante boot do servidor aciona aviso rapidamente
- **WHEN** o usuário acessa a aplicação e uma requisição inicial (como restauração de sessão ou verificação inicial) permanece sem resposta por mais de 3,5 segundos enquanto o backend está em cold start
- **AND** a sonda de disponibilidade em `/api/health` não responde com sucesso dentro do limite de timeout
- **THEN** o sistema exibe imediatamente o diálogo de inicialização do servidor sem aguardar a conclusão dos ~50 segundos da requisição original

#### Scenario: Requisição lenta com servidor saudável não exibe diálogo de cold start
- **WHEN** uma requisição de negócio (como geração de relatório ou filtro pesado) demora mais de 3,5 segundos
- **AND** a sonda de disponibilidade em `/api/health` responde `200 OK`
- **THEN** o diálogo de inicialização do servidor SHALL NOT ser exibido e a requisição segue seu fluxo normal de carregamento

#### Scenario: Erro de negócio ou autenticação com servidor saudável não aciona cold start
- **WHEN** o backend responde com status `400`, `401`, `403`, `404` ou `422` enquanto está saudável
- **THEN** o sistema SHALL NOT exibir o diálogo de inicialização do servidor e SHALL processar o erro normalmente

### Requirement: Recuperação automática única sem necessidade de recarregar a página (F5)
Enquanto o servidor estiver em inicialização, o frontend web SHALL manter um único ciclo de verificação de disponibilidade em `/api/health` e reexecutar automaticamente todas as requisições pendentes assim que o backend voltar a responder `200 OK`, fechando o diálogo sem exigir intervenção manual do usuário.

#### Scenario: Múltiplas requisições falham simultaneamente durante cold start
- **WHEN** cinco ou mais requisições paralelas falham com erro de rede ou `502`/`503`/`504` enquanto o servidor está ligando
- **THEN** o sistema mantém apenas um ciclo ativo de polling em `/api/health`
- **AND** não esgota prematuramente o limite de tentativas por soma concorrente entre requisições
- **AND** reexecuta automaticamente todas as requisições pendentes assim que `/api/health` responder `200 OK`

#### Scenario: Modal nunca permanece travada após o servidor subir
- **WHEN** o diálogo de inicialização do servidor é exibido por qualquer caminho (erro de rede, `502`/`503`/`504` ou timeout de sonda)
- **AND** o endpoint `/api/health` passa a responder `200 OK`
- **THEN** o diálogo transita para o estado de confirmação breve de conexão restabelecida e fecha automaticamente
- **AND** consultas de dados previamente em estado de erro são revalidadas automaticamente

### Requirement: Restauração determinística de sessão e rotas no acesso direto
Ao acessar diretamente uma rota protegida (como `/dashboard`) ou a tela `/login`, o frontend web SHALL coordenar a restauração de sessão com o ciclo de wakeup para que a navegação final reflita o estado real de autenticação assim que o backend estiver acessível.

#### Scenario: Acesso direto a `/dashboard` com servidor dormindo e sessão válida
- **WHEN** o usuário acessa diretamente `/dashboard` com cookie de refresh válido enquanto o backend está em cold start
- **THEN** o sistema exibe o diálogo de inicialização do servidor até `/api/health` responder `200 OK`
- **AND** reexecuta automaticamente a restauração de sessão sem deslogar o usuário prematuramente
- **AND** exibe o `/dashboard` carregado automaticamente ao concluir, sem exigir F5

#### Scenario: Acesso direto a `/dashboard` com servidor dormindo e sessão inválida ou ausente
- **WHEN** o usuário acessa diretamente `/dashboard` sem sessão válida enquanto o backend está em cold start
- **THEN** o sistema aguarda o backend ficar acessível e reexecuta a restauração de sessão
- **AND** ao receber `401 Unauthorized` do backend, fecha o diálogo de inicialização e redireciona o usuário para `/login`

#### Scenario: Acesso direto a `/dashboard` com servidor já acessível
- **WHEN** o usuário acessa diretamente `/dashboard` com o backend já operando normalmente
- **THEN** o diálogo de inicialização do servidor SHALL NOT ser exibido
- **AND** o usuário é direcionado ao `/dashboard` (se sessão válida) ou a `/login` (se sessão inválida)

#### Scenario: Acesso a `/login` com servidor dormindo
- **WHEN** o usuário acessa `/login` enquanto o backend está em cold start
- **THEN** o diálogo centralizado de inicialização do servidor bloqueia interações que falhariam até o backend responder `200 OK`
- **AND** ao recuperar, libera o formulário de login (ou restaura a sessão ativa caso exista cookie válido)

### Requirement: Diferenciação de estado offline e falha recuperável com ação manual
O frontend web SHALL distinguir perda de conectividade local do navegador de cold start do servidor e oferecer recuperação manual explícita quando a reconexão exceder o tempo limite.

#### Scenario: Navegador sem conexão com a internet
- **WHEN** o navegador reporta ausência de conectividade (`offline`) durante uma requisição ou tentativa de reconexão
- **THEN** o diálogo exibe o estado específico de ausência de conexão com a internet em vez da mensagem de inicialização do servidor
- **AND** retoma automaticamente a verificação assim que a conectividade do navegador retornar (`online`)

#### Scenario: Tempo limite de reconexão excedido ou bloqueio persistente
- **WHEN** o backend não responde com sucesso após o tempo limite configurado de tentativas (~120 segundos)
- **THEN** o diálogo permanece visível em estado de erro recuperável em português claro
- **AND** apresenta uma ação primária "Tentar novamente" que reinicia o ciclo de reconexão sem recarregar a página e uma ação secundária "Recarregar página"

### Requirement: Experiência de status clara, confiável e acessível no diálogo de reconexão
O diálogo de reconexão SHALL comunicar o progresso real em português do Brasil com tom objetivo adequado ao contexto financeiro/contábil e conformidade de acessibilidade WCAG 2.1 AA.

#### Scenario: Feedback honesto durante a espera de cold start
- **WHEN** o diálogo está no estado de inicialização do servidor
- **THEN** exibe o tempo decorrido real em formato legível (ex.: `0:18`), a referência estimada honesta (~50 segundos) sem incrementar artificialmente a cada tentativa, etapas descritivas claras e uma barra de progresso contínua que completa para 100% ao conectar
- **AND** anuncia mudanças de estado via região acessível (`role="status"` e `aria-live="polite"`)
- **AND** respeita `prefers-reduced-motion` removendo animações contínuas quando o usuário prefere movimento reduzido
