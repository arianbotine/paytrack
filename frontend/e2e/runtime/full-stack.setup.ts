import fs from 'node:fs';
import path from 'node:path';
import { test as setup } from '@playwright/test';
import {
  AUTH_DIR,
  E2E_URLS,
  E2E_USERS,
  FRONTEND_ROOT,
  FULL_STACK_STATE_PATH,
  RUNTIME_STATE_DIR,
  STANDARD_AUTH_STATE_PATH,
} from './constants.ts';
import {
  readJsonState,
  removeFileIfExists,
  spawnDetached,
} from './process-utils.ts';

async function waitForOrchestratorReady(timeoutMs = 150_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const state = readJsonState<{ ready?: boolean }>(FULL_STACK_STATE_PATH);
    if (state?.ready) {
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  const logPath = path.resolve(
    RUNTIME_STATE_DIR,
    'full-stack-orchestrator.log'
  );
  const logTail = fs.existsSync(logPath)
    ? fs.readFileSync(logPath, 'utf-8').slice(-2000)
    : 'sem log';
  throw new Error(
    `Timeout aguardando orchestrator full-stack ficar pronto.\nLog:\n${logTail}`
  );
}

setup('start full-stack environment and authenticate', async ({ browser }) => {
  removeFileIfExists(FULL_STACK_STATE_PATH);
  fs.mkdirSync(AUTH_DIR, { recursive: true });

  const orchestratorScript = path.resolve(
    FRONTEND_ROOT,
    'e2e/runtime/full-stack-orchestrator.ts'
  );
  const child = spawnDetached('node', [orchestratorScript], {
    cwd: FRONTEND_ROOT,
    env: process.env,
    logFile: path.resolve(RUNTIME_STATE_DIR, 'full-stack-orchestrator.log'),
  });

  if (!child.pid) {
    throw new Error('Falha ao iniciar o orchestrator full-stack.');
  }

  await waitForOrchestratorReady();

  const context = await browser.newContext({
    baseURL: E2E_URLS.frontendFullStack,
  });
  const page = await context.newPage();

  await page.goto('/login');
  await page.getByLabel('Email').fill(E2E_USERS.standard.email);
  await page
    .getByLabel('Senha', { exact: true })
    .fill(E2E_USERS.standard.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();

  await page.waitForURL(url => !url.pathname.includes('/login'), {
    timeout: 20_000,
  });

  if (page.url().includes('/select-organization')) {
    await page.getByText('Org Alpha').click();
    await page.waitForURL('**/dashboard', { timeout: 20_000 });
  }

  await context.storageState({ path: STANDARD_AUTH_STATE_PATH });
  await context.close();
});
