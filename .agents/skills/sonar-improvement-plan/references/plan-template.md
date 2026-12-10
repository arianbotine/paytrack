# Plano de Correções e Melhorias — SonarQube (`<projectKey>`)

> **Projeto:** `<projectKey>`
> **Contexto analisado:** `<branch padrão / branch X / PR #Y>` | `<Código geral / New Code Period>`
> **Data da avaliação:** `<YYYY-MM-DD>`
> **Nota:** Os apontamentos refletem a última análise publicada no servidor SonarQube e foram conferidos com o estado local dos arquivos.

---

## 1. Resumo Executivo

| Indicador | Valor Atual | Observação |
| :--- | :--- | :--- |
| Quality Gate | `OK` / `ERROR` | `<condições falhas ou todas aprovadas>` |
| Bugs | `<n>` | Rating `<A-E>` |
| Vulnerabilidades | `<n>` | Rating `<A-E>` |
| Security Hotspots (`TO_REVIEW`) | `<n>` | `<revisados / pendentes>` |
| Code Smells | `<n>` | Dívida técnica: `<sqale_index>` / Rating `<A-E>` |
| Duplicação | `<x%>` | `<n arquivos duplicados>` |
| Cobertura | `<x%>` | `<principais lacunas>` |
| Riscos de Dependência (SCA) | `<n ou N/A>` | `<críticos/altos>` |

**Principais conclusões:**
- `<2 a 4 bullets objetivos com os maiores ganhos de qualidade/segurança/manutenibilidade>`

---

## 2. Plano de Aplicação por Ondas

### P0 — Crítico / Bloqueadores (Quality Gate, Segurança Alta e Bugs Críticos)

#### Lote P0.1 — `<Título objetivo do lote>`
- **Categoria:** `Security` | `Reliability` | `SCA` | `Quality Gate`
- **Pacote:** `<backend | bff-mobile | frontend | mobile | ai-query-engine>`
- **Regra / Métrica:** `<ruleKey>` (`<N ocorrências>`)
- **Arquivos afetados:**
  - `[arquivo.ts](file:///caminho/absoluto/arquivo.ts#L10-L25)` — `<resumo da ocorrência>`
- **Diagnóstico:** `<causa raiz confirmada no código local>`
- **Modificação proposta:** `<descrição objetiva da correção>`
- **Risco / Esforço:** `<Baixo | Médio | Alto>` / `<Baixo | Médio | Alto>`
- **Validação:** `<comando exato de build/teste para este lote>`

---

### P1 — Alto Impacto (Confiabilidade e Segurança Média)

#### Lote P1.1 — `<Título objetivo do lote>`
- *(mesma estrutura do lote P0.1)*

---

### P2 — Melhoria Estrutural (Manutenibilidade, Complexidade e Duplicação)

#### Lote P2.1 — `<Título objetivo do lote>`
- *(mesma estrutura do lote P0.1)*

---

### P3 — Cobertura de Testes e Higiene (`LOW` / `INFO`)

#### Lote P3.1 — `<Título objetivo do lote>`
- *(mesma estrutura do lote P0.1)*

---

## 3. Itens para Triagem / Possíveis Falsos Positivos

> Nenhum status foi alterado no SonarQube. Confirme abaixo caso queira marcar algum item como `FALSE_POSITIVE`, `ACCEPTED` ou `SAFE`.

| Item / Regra | Arquivo | Justificativa Técnica | Ação Sugerida |
| :--- | :--- | :--- | :--- |
| `<ruleKey / hotspotKey>` | `[arquivo.ts](file:///caminho/absoluto/arquivo.ts#L1)` | `<por que não exige mudança no código>` | `FALSE_POSITIVE` / `ACCEPTED` / `SAFE` |

---

## 4. Ordem Recomendada de Execução e Validação

1. **Onda P0:** `<lotes>` → validar com `<comandos>`
2. **Onda P1:** `<lotes>` → validar com `<comandos>`
3. **Onda P2:** `<lotes>` → validar com `<comandos>`
4. **Onda P3:** `<lotes>` → validar com `<comandos>`
5. **Revalidação no SonarQube:** após commit/push ou análise CI, conferir novamente `get_project_quality_gate_status` e contagem de issues abertas.
