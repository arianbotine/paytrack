# session-lifecycle-and-http-security Specification

## Purpose

Define os requisitos duráveis de ciclo de vida de sessões autenticadas (sessões persistidas de refresh token com rotação, detecção de reuso e revogação real), access tokens efêmeros somente em memória no frontend web, validação de origem em refresh, CORS fail-closed, `trust proxy` e headers HTTP de segurança no backend.

## Requirements

### Requirement: Sessões persistidas de refresh token com rotação e detecção de reuso
O backend SHALL persistir cada sessão de refresh token em banco de dados utilizando exclusivamente o hash criptográfico do token (nunca o token em texto puro), associado a um identificador de família de sessão (`familyId`), usuário e expiração. Cada chamada válida a `POST /api/auth/refresh` SHALL rotacionar o refresh token revogando o anterior, e a reapresentação de um refresh token já rotacionado ou revogado SHALL revogar imediatamente toda a família de sessões e rejeitar a requisição com status `401`.

#### Scenario: Rotação normal de refresh token
- **WHEN** um cliente autenticado envia `POST /api/auth/refresh` com um refresh token ativo e válido
- **THEN** o backend marca o registro anterior como rotacionado/revogado, persiste um novo hash na mesma `familyId`, define o novo cookie `refreshToken` e retorna um novo `accessToken`

#### Scenario: Detecção de reuso de refresh token comprometido
- **WHEN** um refresh token previamente rotacionado ou revogado é reapresentado em `POST /api/auth/refresh`
- **THEN** o backend revoga todas as sessões ativas da mesma `familyId`, limpa o cookie `refreshToken` e responde com status `401`

### Requirement: Revogação server-side em logout, troca de senha e desativação de conta
O backend SHALL revogar sessões de refresh no servidor ao executar logout (`POST /api/auth/logout`, revogando a sessão/família corrente), ao alterar a senha do usuário (`PATCH /api/users/me/password`, revogando todas as sessões ativas do usuário) e ao desativar a conta do usuário.

#### Scenario: Refresh token rejeitado após logout
- **WHEN** o usuário executa `POST /api/auth/logout` e um cliente tenta reutilizar o cookie `refreshToken` anterior em `POST /api/auth/refresh`
- **THEN** o backend rejeita a requisição com status `401`

#### Scenario: Sessões revogadas após alteração de senha
- **WHEN** o usuário altera sua senha via `PATCH /api/users/me/password`
- **THEN** todas as sessões de refresh anteriores do usuário são revogadas no servidor, exigindo nova autenticação em outros dispositivos

### Requirement: Escopo mínimo do cookie de refresh, TTL curto de access token e proteção de origem
O backend SHALL emitir `accessToken` com tempo de expiração curto (`15m` em produção), SHALL definir o cookie de refresh com nome `refreshToken` (preservando compatibilidade com o `bff-mobile`), `HttpOnly`, `Secure` em produção e `Path=/api/auth`, e SHALL validar que o header `Origin`, quando presente em `POST /api/auth/refresh`, pertence à allowlist configurada em `CORS_ORIGINS`.

#### Scenario: Cookie de refresh restrito a /api/auth
- **WHEN** o backend define ou limpa o cookie `refreshToken` em login, registro, Google login, seleção de organização, resgate de convite, refresh ou logout
- **THEN** o header `Set-Cookie` utiliza `Path=/api/auth` e `HttpOnly` (com `Secure` e `SameSite=None` em produção)

#### Scenario: Rejeição de refresh cross-site de origem não autorizada
- **WHEN** um navegador envia `POST /api/auth/refresh` com header `Origin` que não consta em `CORS_ORIGINS` em produção
- **THEN** o backend rejeita a requisição com status `403` sem rotacionar a sessão

#### Scenario: Compatibilidade com chamadas server-to-server do BFF mobile
- **WHEN** o `bff-mobile` envia `POST /api/auth/refresh` encaminhando `Cookie: refreshToken=...` sem header `Origin`
- **THEN** o backend processa a rotação normalmente e retorna `Set-Cookie: refreshToken=...`

### Requirement: CORS multi-origem fail-closed, headers de segurança e trust proxy no backend
O backend SHALL interpretar `CORS_ORIGINS` como lista separada por vírgula (removendo espaços extras), SHALL falhar de forma fechada em produção quando `CORS_ORIGINS` não estiver configurada (nunca liberando `origin: true` com `credentials: true`), SHALL remover origens `localhost` da configuração de produção (`render.yaml`), SHALL habilitar `trust proxy` para resolução correta de IP no rate limiting atrás de proxy reverso e SHALL enviar headers HTTP de segurança padrão (via `helmet`) sem expor `X-Powered-By`.

#### Scenario: Produção com múltiplas origens válidas em CORS_ORIGINS
- **WHEN** o backend inicia em produção com `CORS_ORIGINS` contendo duas origens separadas por vírgula
- **THEN** requisições vindas de qualquer uma das origens listadas recebem cabeçalhos CORS válidos com `Access-Control-Allow-Credentials: true`, e origens fora da lista são rejeitadas

#### Scenario: Produção sem CORS_ORIGINS configurada
- **WHEN** o backend inicia com `NODE_ENV=production` e `CORS_ORIGINS` ausente ou vazia
- **THEN** o backend não cai no fallback permissivo de desenvolvimento (`origin: true`)

#### Scenario: Respostas HTTP sem X-Powered-By e com headers defensivos
- **WHEN** um cliente consome qualquer endpoint da API
- **THEN** a resposta omite `X-Powered-By` e inclui headers defensivos (`X-Content-Type-Options: nosniff`, `X-Frame-Options` / `frame-ancestors`, `Referrer-Policy`)

### Requirement: Access token somente em memória e bootstrap silencioso no frontend web
O frontend web SHALL manter o `accessToken` exclusivamente em memória (nunca persistido em `localStorage` ou `sessionStorage`), SHALL restaurar sessões válidas no carregamento inicial da aplicação via chamada silenciosa a `POST /api/auth/refresh` usando o cookie `HttpOnly`, e SHALL isentar `/auth/google` e `/auth/register` de redirecionamento forçado em respostas `401`.

#### Scenario: Access token ausente do Web Storage após login
- **WHEN** o usuário realiza login no frontend web (por e-mail/senha ou Google)
- **THEN** nenhum JWT de `accessToken` é gravado em `localStorage` ou `sessionStorage`

#### Scenario: Recarregamento de página com sessão válida
- **WHEN** o usuário recarrega o navegador possuindo um cookie `refreshToken` válido
- **THEN** o frontend executa o bootstrap silencioso via `POST /api/auth/refresh`, recompõe `accessToken` em memória e mantém o usuário autenticado sem redirecionar indevidamente para `/login`

#### Scenario: Erro 401 em login com Google preserva feedback na tela
- **WHEN** `POST /api/auth/google` retorna status `401`
- **THEN** o interceptor não recarrega a página para `/login` e permite que a interface exiba a mensagem de erro ao usuário
