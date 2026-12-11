---
trigger: always_on
description: "Evitar comentários no meio do código e preferir documentação estruturada (TSDoc ou docstrings) apenas quando necessário."
---

# Comentários e Documentação de Código

## Princípio geral

Evite comentários inline no meio do código (dentro de funções, blocos, expressões ou narrando passos de execução). O código deve se explicar por meio de nomes claros de variáveis, funções, tipos e pequenas funções auxiliares bem nomeadas.

## O que evitar

- Comentários narrativos que apenas repetem o que o código faz (ex.: `// busca os lançamentos`, `// valida entrada`, `// retorna resultado`).
- Comentários separando seções dentro de funções longas; em vez disso, extraia funções auxiliares com nomes descritivos.
- Código comentado; remova código morto em vez de comentá-lo.
- Blocos de documentação redundantes que apenas parafraseiam nomes e tipos já óbvios na assinatura.

## Quando documentar

Quando for realmente necessário explicar um contrato, regra de negócio não óbvia, invariante, efeito colateral ou restrição de uso, utilize documentação estruturada na declaração:

- **TypeScript / JavaScript** (`backend/`, `bff-mobile/`, `frontend/`, `mobile/`): utilize **TSDoc** (`/** ... */`) em classes, funções, métodos, interfaces, tipos ou constantes relevantes. Use tags como `@param`, `@returns` e `@throws` apenas quando trouxerem contexto além do que os tipos já expressam.
- **Python** (`ai-query-engine/`): utilize **docstrings** (`"""..."""`) no cabeçalho de funções, classes ou módulos quando necessário.

```ts
/**
 * Recalcula o saldo restante de uma conta a pagar após uma baixa parcial.
 *
 * Aplica arredondamento bancário em centavos para evitar divergência com o `Decimal(15,2)`.
 *
 * @throws {BadRequestException} Quando o valor pago excede o saldo pendente.
 */
```

## Exceções permitidas para comentários inline

Use comentários no meio do código somente quando forem estritamente inevitáveis:

- Diretivas de ferramentas ou compilador (ex.: `// eslint-disable-next-line`, `// @ts-expect-error`, `// NOSONAR`, `# noqa`), acompanhadas de motivo curto quando necessário.
- Justificativa breve de uma decisão técnica contra-intuitiva ou workaround externo que não caiba na documentação TSDoc/docstring da declaração.
