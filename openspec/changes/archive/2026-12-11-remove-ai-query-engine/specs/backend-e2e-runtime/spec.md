# backend-e2e-runtime Spec Delta

## MODIFIED Requirements

### Requirement: Integridade da suíte e cobertura dos fluxos atuais da API
A suíte E2E do backend SHALL refletir fielmente os contratos atuais da API, mantendo todos os testes existentes aprovados contra o schema migrado real e cobrindo os fluxos de negócio recentes ou anteriormente descobertos sem depender de serviços externos além do banco efêmero.

#### Scenario: Todos os cenários existentes aprovados contra o schema migrado real
- **WHEN** a suíte completa `npm run test:e2e` é executada sobre a instância efêmera migrada
- **THEN** todos os arquivos de teste existentes passam integralmente, com eventuais divergências antigas reconciliadas frente ao comportamento real da API sem enfraquecer validações de negócio ou de isolamento multi-tenant

#### Scenario: Cobertura E2E de fluxos descobertos e recentes da API
- **WHEN** a suíte completa `npm run test:e2e` é executada
- **THEN** os endpoints de configurações globais de sistema (`system-settings`), relatórios de itens de parcela (`reports/installment-items`) e consulta/estorno individual de pagamentos (`payments/:id`) são validados ponta a ponta quanto a autenticação, autorização, isolamento por organização e persistência

#### Scenario: Execução seletiva de um único arquivo de teste
- **WHEN** o desenvolvedor executa `npm run test:e2e -- <filtro-de-arquivo>` sem infraestrutura prévia ativa
- **THEN** o runtime provisiona a instância efêmera, executa apenas os testes filtrados com contexto isolado e remove a instância efêmera ao final
