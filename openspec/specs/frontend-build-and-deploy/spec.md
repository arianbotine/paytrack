# frontend-build-and-deploy Specification

## Purpose

Define os requisitos duráveis de higiene de imports, empacotamento de chunks, cache de assets estáticos e configuração determinística de runtime e deploy do frontend no Vercel.

## Requirements

### Requirement: Higiene de imports de ícones e date pickers com proteção contra regressão
O código-fonte do frontend SHALL importar componentes de ícones (`@mui/icons-material`) e de seleção de data (`@mui/x-date-pickers`) exclusivamente via subpath imports, com verificação automática no linter que bloqueia novos barrel imports desses pacotes.

#### Scenario: Bloqueio de barrel import pelo linter
- **WHEN** um arquivo em `frontend/src` importa símbolos diretamente de `@mui/icons-material` ou `@mui/x-date-pickers` via barrel import
- **THEN** a execução do linter (`npm run lint:check`) falha acusando import restrito

#### Scenario: Build de produção com subpath imports
- **WHEN** o build de produção do frontend (`npm run build`) é executado após a migração para subpath imports
- **THEN** o bundle é gerado sem carregar o índice completo de `@mui/icons-material` nem o pacote inteiro de `@mui/x-date-pickers` no entrypoint inicial

### Requirement: Biblioteca única de manipulação de datas no frontend
O frontend SHALL utilizar uma única biblioteca de manipulação de datas (`date-fns`) tanto na lógica de domínio quanto nos componentes de seleção de data, sem manter bibliotecas concorrentes de data no bundle de produção.

#### Scenario: Seleção e formatação de data em pt-BR sem regressão funcional
- **WHEN** o usuário abre o filtro de próximo vencimento ou o diálogo de edição de pagamento
- **THEN** os seletores de data e rótulos formatados operam em português do Brasil (`pt-BR`) preservando o formato de entrada e saída esperado pela API

#### Scenario: Ausência de biblioteca duplicada de datas
- **WHEN** as dependências de produção do frontend são inspecionadas
- **THEN** apenas `date-fns` consta como biblioteca de datas, sem dependência de `dayjs`

### Requirement: Divisão efetiva de chunks de vendor e compilação TypeScript incremental
O build de produção do frontend SHALL agrupar o runtime base de React e roteamento em um chunk de vendor dedicado e reutilizar metadados incrementais de checagem de tipos entre builds consecutivos quando o cache de build estiver presente.

#### Scenario: Chunk vendor-react contendo runtime de roteamento
- **WHEN** o build de produção (`npm run build`) é concluído
- **THEN** o chunk `vendor-react` agrupa os módulos de roteamento e runtime React em vez de produzir um wrapper residual praticamente vazio

#### Scenario: Preservação de estado incremental de tipos
- **WHEN** `tsc -b` é executado no build do frontend
- **THEN** o arquivo `.tsbuildinfo` é gerado dentro de `node_modules/.tmp/` para reaproveitamento no cache de build

### Requirement: Configuração determinística de runtime e headers de cache no Vercel
O projeto frontend SHALL fixar a versão major do Node.js sem range aberto para upgrades automáticos, delegar variáveis de ambiente às Environment Variables do projeto Vercel e servir assets com hash sob `/assets/` com cache imutável de longa duração.

#### Scenario: Ausência de upgrade automático de major do Node.js
- **WHEN** um deploy do frontend é executado no Vercel
- **THEN** o runtime utiliza exatamente a linha `26.x` alinhada entre `package.json` e Project Settings, sem warnings de sobrescrita ou de upgrade automático para majors futuras

#### Scenario: Cache imutável de assets com hash
- **WHEN** um cliente solicita qualquer recurso estático em `/assets/*`
- **THEN** a resposta inclui o header `Cache-Control: public, max-age=31536000, immutable`

#### Scenario: Fonte única de variáveis de ambiente no Vercel
- **WHEN** o deploy do frontend é construído para produção ou preview no Vercel
- **THEN** `VITE_API_URL` é resolvida a partir das Environment Variables configuradas no projeto Vercel, sem sobrescrita fixa no arquivo `vercel.json`

### Requirement: Headers HTTP de segurança no deploy do frontend na Vercel
O arquivo de configuração de deploy do frontend (`frontend/vercel.json`) SHALL configurar headers HTTP de segurança em todas as rotas (`/(.*)`) preservando a compatibilidade com Google Identity Services (`Cross-Origin-Opener-Policy: same-origin-allow-popups`), Google Fonts, MUI/Emotion e chamadas à API de produção em `onrender.com`.

#### Scenario: Resposta HTML com CSP estrita para scripts e proteção contra clickjacking
- **WHEN** um cliente solicita qualquer rota da SPA hospedada na Vercel
- **THEN** a resposta inclui os headers `Content-Security-Policy` (com `script-src 'self' https://accounts.google.com` sem `'unsafe-inline'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'` e `connect-src` permitindo a API de produção e `https://accounts.google.com`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restritiva e `Strict-Transport-Security`

#### Scenario: Compatibilidade preservada com popup do Google Login e fontes
- **WHEN** um usuário acessa a tela de login em produção e utiliza o botão de autenticação do Google
- **THEN** o script do Google Identity Services, o popup OAuth (`Cross-Origin-Opener-Policy: same-origin-allow-popups`) e as fontes do Google Fonts carregam sem bloqueios de CSP
