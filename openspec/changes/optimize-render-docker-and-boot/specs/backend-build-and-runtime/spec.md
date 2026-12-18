# Spec Delta: backend-build-and-runtime

## Purpose

Define os requisitos duráveis de empacotamento Docker (imagem base pinada, cache de dependências, contexto enxuto e execução direta do runtime Node.js) e inicialização em produção (exposição condicional de documentação OpenAPI, carregamento de variáveis de ambiente, conexão sob demanda ao banco de dados e encerramento gracioso) para os serviços backend e BFF mobile do PayTrack.

## ADDED Requirements

### Requirement: Empacotamento Docker determinístico e enxuto para backend e BFF mobile

Os serviços `backend` e `bff-mobile` SHALL utilizar builds multi-stage com versão explícita de Node.js Alpine alinhada ao `.nvmrc`, isolamento da camada de instalação de dependências em relação a arquivos de código-fonte e schema, exclusão de arquivos de desenvolvimento via `.dockerignore` e execução direta do entrypoint compilado (`node dist/main`) sob gerenciador de sinais (`dumb-init`) com usuário não-root e `NODE_ENV=production`.

#### Scenario: Rebuild após alteração apenas de código-fonte ou testes
- **WHEN** um arquivo de teste, cobertura ou documentação é alterado sem modificar `package.json` ou `package-lock.json`
- **THEN** o contexto Docker exclui esses arquivos via `.dockerignore` e a camada de instalação de dependências permanece em cache sem reinstalação completa

#### Scenario: Execução da imagem de produção sem wrapper de gerenciador de pacotes
- **WHEN** o container de produção do backend ou do BFF mobile é iniciado
- **THEN** o processo da aplicação é iniciado diretamente com `node dist/main` sob `dumb-init`, executando com usuário não-root e `NODE_ENV=production`, sem processo intermediário do `npm`

#### Scenario: Imagem de produção do backend sem artefatos desnecessários de CLI
- **WHEN** a imagem final de produção do backend é construída
- **THEN** o stage de produção não instala `openssl` nem copia diretórios de schema/migrações de banco de dados para o container de runtime

### Requirement: Documentação OpenAPI condicional em produção

Os serviços `backend` (`/api/docs`) e `bff-mobile` (`/bff/docs`) SHALL montar a documentação OpenAPI/Swagger automaticamente fora de produção (`NODE_ENV !== 'production'`) e SHALL desabilitar sua geração e exposição por padrão em produção, permitindo reativação explícita via variável de ambiente `ENABLE_SWAGGER=true`.

#### Scenario: Inicialização em produção sem flag explícita
- **WHEN** o backend ou o BFF mobile inicia com `NODE_ENV=production` e `ENABLE_SWAGGER` ausente ou diferente de `'true'`
- **THEN** o documento OpenAPI não é gerado no startup e as rotas `/api/docs` e `/bff/docs` não são montadas

#### Scenario: Inicialização em produção com opt-in explícito
- **WHEN** o backend ou o BFF mobile inicia com `NODE_ENV=production` e `ENABLE_SWAGGER=true`
- **THEN** a documentação OpenAPI é gerada e servida normalmente em `/api/docs` ou `/bff/docs`

#### Scenario: Inicialização em desenvolvimento local
- **WHEN** o backend ou o BFF mobile inicia com `NODE_ENV` diferente de `'production'`
- **THEN** a documentação OpenAPI continua disponível em `/api/docs` e `/bff/docs` sem exigir configuração adicional

### Requirement: Carregamento de arquivo `.env` restrito a ambientes fora de produção

O backend SHALL ignorar a leitura de arquivo `.env` local quando executado com `NODE_ENV=production` ou `NODE_ENV=test`, consumindo exclusivamente as variáveis de ambiente injetadas pelo ambiente de execução.

#### Scenario: Startup em produção sem arquivo `.env`
- **WHEN** o backend inicia com `NODE_ENV=production`
- **THEN** a aplicação não tenta carregar arquivo `.env` local e utiliza diretamente `process.env` fornecido pela plataforma

### Requirement: Abertura imediata da porta HTTP com conexão sob demanda ao banco e encerramento gracioso

O backend SHALL concluir a inicialização do servidor HTTP sem aguardar abertura síncrona de conexão com o banco de dados durante o bootstrap, estabelecendo conexões sob demanda na primeira operação de persistência, e tanto o backend quanto o BFF mobile SHALL habilitar hooks de encerramento gracioso para sinais do sistema operacional.

#### Scenario: Startup do backend com banco de dados suspenso (scale-to-zero)
- **WHEN** o backend inicia enquanto a instância PostgreSQL está suspensa por inatividade
- **THEN** o servidor HTTP inicia e responde imediatamente em `/api/health` sem bloquear o bootstrap aguardando reativação do banco

#### Scenario: Encerramento gracioso ao receber sinal de término
- **WHEN** o container do backend ou do BFF mobile recebe `SIGTERM` ou `SIGINT`
- **THEN** o processo recebe o sinal via `dumb-init` e executa os shutdown hooks configurados antes de finalizar
