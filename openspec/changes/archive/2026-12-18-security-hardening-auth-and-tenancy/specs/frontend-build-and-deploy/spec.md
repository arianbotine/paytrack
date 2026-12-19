# Spec Delta

## ADDED Requirements

### Requirement: Headers HTTP de segurança no deploy do frontend na Vercel
O arquivo de configuração de deploy do frontend (`frontend/vercel.json`) SHALL configurar headers HTTP de segurança em todas as rotas (`/(.*)`) preservando a compatibilidade com Google Identity Services (`Cross-Origin-Opener-Policy: same-origin-allow-popups`), Google Fonts, MUI/Emotion e chamadas à API de produção em `onrender.com`.

#### Scenario: Resposta HTML com CSP estrita para scripts e proteção contra clickjacking
- **WHEN** um cliente solicita qualquer rota da SPA hospedada na Vercel
- **THEN** a resposta inclui os headers `Content-Security-Policy` (com `script-src 'self' https://accounts.google.com` sem `'unsafe-inline'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'` e `connect-src` permitindo a API de produção e `https://accounts.google.com`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restritiva e `Strict-Transport-Security`

#### Scenario: Compatibilidade preservada com popup do Google Login e fontes
- **WHEN** um usuário acessa a tela de login em produção e utiliza o botão de autenticação do Google
- **THEN** o script do Google Identity Services, o popup OAuth (`Cross-Origin-Opener-Policy: same-origin-allow-popups`) e as fontes do Google Fonts carregam sem bloqueios de CSP
