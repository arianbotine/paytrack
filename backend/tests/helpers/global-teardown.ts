import { dropDatabaseForce } from './e2e-database.helper';
import type { E2EGlobalState } from './global-setup';

declare global {
  // eslint-disable-next-line no-var
  var __PAYTRACK_E2E_GLOBAL_STATE__: E2EGlobalState | undefined;
}

export default async function globalTeardown(): Promise<void> {
  const state = globalThis.__PAYTRACK_E2E_GLOBAL_STATE__;

  if (!state) {
    return;
  }

  try {
    if (state.usingExternalDatabase) {
      await dropDatabaseForce(state.adminDatabaseUrl, state.templateDatabase);
    } else if (state.container) {
      await state.container.stop();
    }
  } finally {
    globalThis.__PAYTRACK_E2E_GLOBAL_STATE__ = undefined;
  }
}

