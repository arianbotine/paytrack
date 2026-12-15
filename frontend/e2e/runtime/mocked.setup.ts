import path from 'node:path';
import { test as setup } from '@playwright/test';
import {
  E2E_PORTS,
  E2E_URLS,
  FRONTEND_ROOT,
  MOCKED_STATE_PATH,
  RUNTIME_STATE_DIR,
} from './constants.ts';
import {
  spawnDetached,
  waitForHttpOk,
  writeJsonState,
} from './process-utils.ts';

setup('start mocked vite server', async () => {
  const child = spawnDetached(
    'npx',
    [
      'vite',
      '--host',
      '127.0.0.1',
      '--port',
      String(E2E_PORTS.frontendMocked),
      '--strictPort',
      '--bypass-lock',
    ],
    {
      cwd: FRONTEND_ROOT,
      env: {
        ...process.env,
        VITE_API_URL: E2E_URLS.mockedApi,
      },
      logFile: path.resolve(RUNTIME_STATE_DIR, 'mocked-vite.log'),
    }
  );

  if (!child.pid) {
    throw new Error('Falha ao iniciar servidor Vite para o projeto mocked.');
  }

  writeJsonState(MOCKED_STATE_PATH, { pid: child.pid });
  await waitForHttpOk(E2E_URLS.frontendMocked, 30_000);
});
