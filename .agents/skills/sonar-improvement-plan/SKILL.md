---
name: sonar-improvement-plan
description: >-
  Avalia oportunidades de correções, ajustes e melhorias recomendadas pelo
  SonarQube usando exclusivamente as ferramentas do MCP server (`sonarqube`) e
  gera um plano estruturado e priorizado para aplicação das modificações. Use
  quando o usuário pedir para auditar o projeto no SonarQube, levantar débitos
  técnicos, avaliar issues/hotspots/duplicações/cobertura/dependências do
  SonarQube ou montar um plano de correções e melhorias a partir do SonarQube.
---

# Plano de Correções e Melhorias via SonarQube MCP

Esta skill coleta os indicadores e apontamentos do projeto através do **SonarQube MCP Server**, realiza triagem no código local e produz um **plano priorizado de aplicação** pronto para revisão e aprovação antes de qualquer alteração no código.

## Regras de Execução (Guardrails)

- **Somente leitura na fase de avaliação:** não edite código-fonte e não chame `change_sonar_issue_status` nem `change_security_hotspot_status` durante a avaliação/planejamento. Alterações só ocorrem após aprovação explícita do usuário.
- **Fonte primária é o MCP `sonarqube`:** utilize as ferramentas do servidor MCP `sonarqube` (`call_mcp_tool` / ferramentas `sonarqube`) para todas as consultas ao SonarQube.
- **Lembrete sobre análise do servidor:** os dados retornados pelo SonarQube refletem a última análise publicada no servidor e podem não incluir alterações locais não commitadas; sempre valide os trechos no código local antes de incluir no plano.
- **Contexto do PayTrack:** respeite as regras de `AGENTS.md` e dos guias em `.github/instructions/` (isolamento multi-tenant com `organizationId`, precisão `Decimal(15,2)`, datas UTC/ISO, sem migrações arquiteturais incidentais entre módulos legados e refatorados, e sem expor segredos).

---

## Etapa 1 — Resolver Projeto e Escopo

1. **Identificar `projectKey`** seguindo a ordem:
   - `.sonar-config.json` (`project.projectKey`) na raiz do repositório;
   - `.vscode/settings.json` (`sonarlint.connectedMode.project.projectKey`);
   - `sonar-project.properties` (`sonar.projectKey`);
   - Caso ausente ou ambíguo, chamar `search_my_sonarqube_projects` no MCP `sonarqube`.
2. **Definir contexto de análise** (branch, PR ou escopo parcial):
   - Se o usuário pedir avaliação de um **PR**, descobrir a chave com `list_pull_requests` e passar `pullRequest` (nunca passar nome de branch git em `pullRequest`).
   - Se o usuário pedir uma **branch específica**, validar o nome com `list_branches` e passar `branch`.
   - Caso não especificado, omitir `branch` e `pullRequest` para consultar a branch padrão (`main`).
   - **Nunca** enviar `branch` e `pullRequest` na mesma chamada.
   - Se o usuário pedir apenas código novo, usar `inNewCodePeriod: true` (em issues) e `sinceLeakPeriod: true` (em hotspots). Se pedir foco em uma pasta/pacote (`backend/`, `frontend/`, `bff-mobile/`, `mobile/`, `ai-query-engine/`), filtrar após a coleta ou via parâmetro `files`.

---

## Etapa 2 — Coleta de Dados via MCP `sonarqube`

Execute as consultas independentes em paralelo para reduzir latência:

1. **Quality Gate e Métricas Gerais**
   - `get_project_quality_gate_status(projectKey)`
   - `get_component_measures(projectKey, metricKeys: ["ncloc", "bugs", "vulnerabilities", "code_smells", "security_hotspots", "coverage", "duplicated_lines_density", "sqale_index", "reliability_rating", "security_rating", "sqale_rating", "cognitive_complexity"])`
2. **Issues Abertas (Bugs, Vulnerabilidades e Code Smells)**
   - `search_sonar_issues_in_projects(projectKeys: [projectKey], issueStatuses: ["OPEN", "CONFIRMED"], severities: ["BLOCKER", "HIGH"], pageSize: 100)`
   - `search_sonar_issues_in_projects(projectKeys: [projectKey], issueStatuses: ["OPEN", "CONFIRMED"], severities: ["MEDIUM"], pageSize: 100)`
   - `search_sonar_issues_in_projects(projectKeys: [projectKey], issueStatuses: ["OPEN", "CONFIRMED"], severities: ["LOW", "INFO"], pageSize: 100)`
   - Paginar (`pageIndex`) quando o total ultrapassar `pageSize` e for relevante para o escopo.
3. **Security Hotspots Pendentes**
   - `search_security_hotspots(projectKey, status: "TO_REVIEW", pageSize: 100)`
4. **Riscos de Dependências (SCA)**
   - `search_dependency_risks(projectKey, pageSize: 100)`
   - Se o recurso não estiver disponível no plano/organização, registrar como "não disponível / sem apontamentos" sem interromper o restante da avaliação.
5. **Duplicações de Código**
   - `search_duplicated_files(projectKey)`
6. **Cobertura de Testes**
   - `search_files_by_coverage(projectKey, maxCoverage: 80, pageSize: 100)`

---

## Etapa 3 — Aprofundamento e Triagem no Código Local

Antes de montar o plano, faça uma triagem técnica direcionada:

1. **Detalhes de Regras e Hotspots Críticos:**
   - Chamar `show_rule(key)` para as regras mais recorrentes ou de severidade `BLOCKER`/`HIGH` cuja correção ideal não seja óbvia.
   - Chamar `show_security_hotspot(hotspotKey)` para os hotspots `TO_REVIEW` de maior risco.
   - Para os principais arquivos ofensores de duplicação e cobertura crítica (regras de negócio, financeiro, autenticação), consultar `get_duplications(key)` e `get_file_coverage_details(key)`.
2. **Validação no Código Local:**
   - Ler os trechos correspondentes dos arquivos locais para confirmar que os apontamentos ainda existem na árvore atual.
   - Sinalizar separadamente itens que aparentam ser **falsos positivos**, **aceitação consciente** ou **já corrigidos localmente** (sem alterar status no SonarQube ainda).
3. **Agrupamento em Lotes Coesos:**
   - Agrupar apontamentos por **pacote/módulo** e **tipo de correção** (ex.: mesma regra em vários arquivos ou múltiplas issues no mesmo módulo) para gerar mudanças pequenas, testáveis e fáceis de revisar.

---

## Etapa 4 — Priorização em Ondas (P0 a P3)

Classifique todas as oportunidades encontradas nas 4 ondas abaixo:

| Prioridade | Foco | Critérios |
| :--- | :--- | :--- |
| **P0 — Crítico / Bloqueador** | Quality Gate & Segurança Alta | Condições falhas do Quality Gate, vulnerabilidades `BLOCKER`/`HIGH`, bugs `BLOCKER`/`HIGH`, Security Hotspots críticos, vulnerabilidades críticas de dependência (SCA). |
| **P1 — Alto Impacto** | Confiabilidade & Segurança Média | Bugs `MEDIUM`, vulnerabilidades `MEDIUM`, demais Security Hotspots `TO_REVIEW`, riscos relevantes em fluxos financeiros ou multi-tenant. |
| **P2 — Melhoria Estrutural** | Manutenibilidade & Duplicação | Code smells `HIGH`/`MEDIUM`, complexidade cognitiva elevada (>15), duplicações relevantes entre arquivos/módulos. |
| **P3 — Cobertura & Higiene** | Testes & Ajustes Menores | Cobertura baixa em regras de negócio críticas, code smells `LOW`/`INFO` e padronização. |

---

## Etapa 5 — Geração do Plano de Aplicação

1. Monte o plano seguindo o modelo em [references/plan-template.md](./references/plan-template.md).
2. Salve o plano como um **artifact markdown** (ex.: `sonar_improvement_plan.md`) com `UserFacing: true` e `RequestFeedback: true` para que o usuário possa revisar, comentar e aprovar a execução.
3. Para cada lote do plano, inclua obrigatoriamente:
   - Pacote/área afetada (`backend`, `bff-mobile`, `frontend`, `mobile`, `ai-query-engine`);
   - Regra Sonar (`ruleKey`) ou métrica e volume de ocorrências;
   - Arquivos afetados com links clicáveis;
   - Estratégia concreta de correção (respeitando a arquitetura do módulo);
   - Estimativa de risco e esforço (`Baixo`, `Médio`, `Alto`);
   - Comando exato de validação pós-alteração conforme `AGENTS.md`:
     - `backend`: `cd backend && npm run build` e `npm test -- --runInBand` (ou teste específico do módulo);
     - `bff-mobile`: `cd bff-mobile && npm run build`;
     - `frontend`: `cd frontend && npm run build`;
     - `mobile`: `cd mobile && npm run ts:check` e `npm run lint`;
     - Evitar scripts `lint` com `--fix` sem inspecionar o diff antes.
4. Na resposta final ao usuário, **não repita o conteúdo inteiro do artifact**: aponte para o artifact gerado, destaque os principais números/gargalos e pergunte quais ondas ou lotes ele deseja aprovar para execução.

---

## Etapa 6 — Execução (Somente Após Aprovação)

Quando o usuário aprovar o plano (todo ou parcialmente):

1. Execute **um lote por vez**, seguindo a ordem de prioridade aprovada (P0 → P3).
2. Após cada lote, rode a validação específica do pacote alterado e confirme que build/testes passaram.
3. Caso algum item exija marcação como `FALSE_POSITIVE` ou `ACCEPTED`/`SAFE` no SonarQube, peça confirmação explícita antes de usar `change_sonar_issue_status` ou `change_security_hotspot_status`.
