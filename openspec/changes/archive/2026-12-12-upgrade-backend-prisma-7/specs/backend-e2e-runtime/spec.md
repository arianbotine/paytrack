# Spec Delta

## MODIFIED Requirements

### Requirement: Ambiente de teste autocontido e isolado de configurações locais
O runtime E2E SHALL operar com configuração de ambiente própria e determinística, forçando modo de teste e impedindo que arquivos `.env` locais ou variáveis de desenvolvimento do shell vazem ou causem falhas na suíte — inclusive durante o carregamento da configuração de migrações do ORM, a geração do cliente de banco e o bootstrap da aplicação.

#### Scenario: Execução em clone limpo sem arquivo `.env`
- **WHEN** `npm run test:e2e` é executado sem `backend/.env` presente e sem `DATABASE_URL` ou segredos JWT exportados no shell
- **THEN** o runtime aplica valores determinísticos de teste, garante que o cliente do ORM esteja gerado no diretório configurado antes de iniciar os testes e conclui a suíte sem erros de configuração ausente

#### Scenario: Proteção contra variáveis de desenvolvimento no ambiente local
- **WHEN** `backend/.env` existe ou o shell possui `NODE_ENV=development` e `DATABASE_URL` apontando para o banco de desenvolvimento
- **THEN** o runtime força o modo de teste, ignora o `.env` local de desenvolvimento tanto no bootstrap da aplicação quanto na configuração de CLI de migrações e direciona todas as operações de banco exclusivamente para a instância efêmera
