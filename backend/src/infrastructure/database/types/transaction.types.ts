declare const TRANSACTION_CONTEXT_BRAND: unique symbol;

/**
 * Contexto transacional opaco utilizado para coordenar operações entre múltiplos repositories
 * sem expor a interface interna do cliente ORM às camadas de aplicação e domínio.
 */
export interface TransactionContext {
  readonly [TRANSACTION_CONTEXT_BRAND]: true;
}

export interface TransactionOptions {
  maxWait?: number;
  timeout?: number;
}
