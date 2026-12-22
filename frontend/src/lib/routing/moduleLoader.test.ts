import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ChunkLoadTimeoutError,
  createModuleLoader,
  isChunkLoadError,
} from './moduleLoader.ts';

describe('createModuleLoader', () => {
  it('resolves once and caches the loaded module', async () => {
    let calls = 0;
    const loader = createModuleLoader(async () => {
      calls += 1;
      return { default: 'DashboardPage' };
    });

    assert.equal(loader.isLoaded(), false);
    const first = await loader.load();
    const second = await loader.load();

    assert.deepEqual(first, { default: 'DashboardPage' });
    assert.equal(first, second);
    assert.equal(calls, 1);
    assert.equal(loader.isLoaded(), true);
  });

  it('deduplicates concurrent in-flight loads', async () => {
    let calls = 0;
    let release!: (value: { default: string }) => void;

    const loader = createModuleLoader(
      () =>
        new Promise<{ default: string }>(resolve => {
          calls += 1;
          release = resolve;
        })
    );

    const p1 = loader.load();
    const p2 = loader.preload();

    release({ default: 'PayablesPage' });

    const [r1, r2] = await Promise.all([p1, p2]);
    assert.deepEqual(r1, { default: 'PayablesPage' });
    assert.deepEqual(r2, { default: 'PayablesPage' });
    assert.equal(calls, 1);
  });

  it('retries transient failures before succeeding', async () => {
    let calls = 0;
    const loader = createModuleLoader(
      async () => {
        calls += 1;
        if (calls < 3) {
          throw new TypeError('Failed to fetch dynamically imported module');
        }
        return { default: 'ReceivablesPage' };
      },
      { maxRetries: 2, retryDelayMs: 5, timeoutMs: 1000 }
    );

    const result = await loader.load();
    assert.deepEqual(result, { default: 'ReceivablesPage' });
    assert.equal(calls, 3);
  });

  it('does not permanently cache failures and allows a later retry to succeed', async () => {
    let shouldFail = true;
    const loader = createModuleLoader(
      async () => {
        if (shouldFail) {
          throw new TypeError('Failed to fetch dynamically imported module');
        }
        return { default: 'PaymentsPage' };
      },
      { maxRetries: 1, retryDelayMs: 5, timeoutMs: 1000 }
    );

    await assert.rejects(() => loader.load(), /dynamically imported module/i);
    assert.equal(loader.isLoaded(), false);

    shouldFail = false;
    const recovered = await loader.load();
    assert.deepEqual(recovered, { default: 'PaymentsPage' });
    assert.equal(loader.isLoaded(), true);
  });

  it('fails with ChunkLoadTimeoutError when import hangs beyond timeoutMs', async () => {
    const loader = createModuleLoader(
      () => new Promise<{ default: string }>(() => undefined),
      { maxRetries: 0, retryDelayMs: 5, timeoutMs: 25 }
    );

    await assert.rejects(
      () => loader.load(),
      error => error instanceof ChunkLoadTimeoutError
    );
    assert.equal(loader.isLoaded(), false);
  });
});

describe('isChunkLoadError', () => {
  it('detects dynamic import and chunk load errors', () => {
    assert.equal(isChunkLoadError(new ChunkLoadTimeoutError(1000)), true);
    assert.equal(
      isChunkLoadError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://app.example/assets/PayablesPage-abc.js'
        )
      ),
      true
    );
    assert.equal(
      isChunkLoadError(new Error('Importing a module script failed.')),
      true
    );
    assert.equal(isChunkLoadError(new Error('Loading chunk 42 failed.')), true);
  });

  it('returns false for regular runtime errors', () => {
    assert.equal(isChunkLoadError(new Error('Cannot read properties')), false);
    assert.equal(isChunkLoadError('string error'), false);
    assert.equal(isChunkLoadError(null), false);
  });
});
