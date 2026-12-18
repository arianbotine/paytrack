# federated-auth Specification

## Purpose

Definir o contrato comportamental da autenticação federada multi-provedor do PayTrack, garantindo isolamento técnico por provedor com endpoints dedicados, verificação criptográfica de credenciais externas, vínculo persistente por identificador imutável do provedor, unificação segura de contas por e-mail verificado e integração oficial com Google Identity Services (GIS).

## Requirements

### Requirement: Autenticação via Google Identity Services (GIS) com endpoint dedicado
O sistema SHALL disponibilizar o endpoint público `POST /api/auth/google` que recebe um `idToken` emitido pelo Google Identity Services (GIS), valida sua assinatura criptográfica, emissor (`iss`), audiência (`aud`), expiração (`exp`) e status de verificação de e-mail (`email_verified`), e emite a sessão própria da aplicação (`accessToken` + cookie `refreshToken` `httpOnly`).

#### Scenario: Login bem-sucedido com ID Token válido do Google
- **WHEN** o cliente envia `POST /api/auth/google` com um `idToken` válido emitido para o Client ID configurado da aplicação e com `email_verified: true`
- **THEN** a API valida o token no servidor, autentica ou provisiona o usuário correspondente e retorna `200 OK` com `{ user, accessToken }` e cookie `refreshToken` `httpOnly`

#### Scenario: Rejeição de ID Token inválido, expirado ou de audiência divergente
- **WHEN** o cliente envia `POST /api/auth/google` com um `idToken` adulterado, expirado ou emitido para outro Client ID
- **THEN** a API MUST rejeitar a requisição com `401 Unauthorized` e mensagem clara em português sem criar usuário nem emitir tokens

#### Scenario: Rejeição de payload malformado ou com campos não permitidos
- **WHEN** o cliente envia `POST /api/auth/google` sem `idToken` ou contendo propriedades fora do contrato esperado
- **THEN** a API MUST rejeitar a requisição com `400 Bad Request`

### Requirement: Identificação persistente por identificador imutável do provedor
O sistema SHALL persistir o vínculo entre cada usuário da aplicação e suas identidades externas usando o par único `(provider, providerAccountId)`, utilizando a claim imutável `sub` do provedor como `providerAccountId` e realizando a busca primária de autenticação por esse par antes de qualquer busca por e-mail.

#### Scenario: Reconhecimento do usuário mesmo após alteração do e-mail no provedor
- **WHEN** um usuário já vinculado ao Google realiza novo login com o mesmo `sub`, ainda que o e-mail retornado pelo provedor tenha sido alterado
- **THEN** o sistema localiza o usuário existente pelo vínculo `(GOOGLE, sub)` e autentica na mesma conta sem criar usuário duplicado

### Requirement: Unificação segura de contas por e-mail verificado
O sistema SHALL unificar automaticamente uma identidade externa inédita a uma conta existente quando o e-mail normalizado coincidir e o provedor confirmar `emailVerified === true`, preservando integralmente credenciais locais existentes (`password`) para que o usuário possa autenticar tanto pelo provedor quanto por e-mail e senha.

#### Scenario: Unificação de login Google com conta local existente por e-mail e senha
- **WHEN** um usuário que já possui conta cadastrada com e-mail e senha faz login com Google utilizando o mesmo e-mail com `email_verified: true`
- **THEN** o sistema cria o vínculo `(GOOGLE, sub)` associado ao usuário existente sem sobrescrever nem remover sua senha local
- **AND** o usuário continua apto a autenticar futuramente tanto por e-mail e senha quanto pelo botão do Google

#### Scenario: Provisionamento automático de nova conta quando o e-mail é inédito
- **WHEN** um usuário realiza login com Google com `email_verified: true` e não existe vínculo prévio nem conta com o mesmo e-mail normalizado
- **THEN** o sistema cria atomicamente uma conta ativa sem organizações (`password: null`) e seu vínculo `(GOOGLE, sub)`
- **AND** retorna sessão autenticada para seleção ou ingresso em organização

#### Scenario: Bloqueio de unificação quando o e-mail do provedor não é verificado
- **WHEN** o provedor externo retorna uma identidade cujo atributo `emailVerified` é falso ou ausente
- **THEN** o sistema MUST rejeitar a autenticação com `401 Unauthorized` e mensagem em português, sem vincular nem criar conta

#### Scenario: Manutenção do bloqueio de contas inativadas
- **WHEN** um usuário existente com `isActive: false` tenta autenticar via provedor externo (por `sub` vinculado ou por e-mail coincidente)
- **THEN** o sistema MUST rejeitar a autenticação com `401 Unauthorized` e mensagem em português

### Requirement: Botão oficial Sign in with Google (GIS) nas telas de entrada web
A aplicação web SHALL renderizar o botão oficial do Google Identity Services (GIS) em modo popup nas páginas de login e cadastro, sem acionar One Tap automático, enviando a credencial obtida diretamente ao endpoint `POST /api/auth/google` sem redirecionamentos intermediários nem páginas de callback OAuth.

#### Scenario: Autenticação direta via botão oficial GIS na tela de login ou cadastro
- **WHEN** o usuário conclui a autenticação no popup oficial do Google a partir da tela de login ou cadastro
- **THEN** o frontend envia o `idToken` recebido para `POST /api/auth/google`, armazena a sessão autenticada e redireciona o usuário conforme suas organizações disponíveis (ou painel administrativo)
- **AND** em caso de erro de autenticação, exibe mensagem clara em português na própria página sem perder o contexto da tela

### Requirement: Remoção completa do fluxo OAuth legado
O sistema SHALL remover integralmente as rotas, middleware, página de callback, tabelas `ba_*` e dependências do antigo fluxo OAuth baseado em `better-auth`, não mantendo endpoints, arquivos ou variáveis obsoletas ativas.

#### Scenario: Inexistência das rotas legadas de callback e troca de token
- **WHEN** uma requisição é feita para `/api/auth-social/*` ou `POST /api/auth/google/token`
- **THEN** a API não expõe mais esses endpoints e responde com `404 Not Found`
