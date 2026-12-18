import { defineConfig, devices } from '@playwright/test';

export const E2E_PORTS = {
  backend: 3100,
  frontendFullStack: 5174,
  frontendMocked: 5175,
  mockedApi: 3199,
} as const;

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ['html', { open: 'never', outputFolder: '../playwright-report' }],
    ['list'],
  ],
  use: {
    ...devices['Desktop Chrome'],
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  },
  projects: [
    {
      name: 'mocked',
      testDir: './specs/mocked',
      dependencies: ['mocked-setup'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: `http://127.0.0.1:${E2E_PORTS.frontendMocked}`,
      },
    },
    {
      name: 'full-stack',
      testDir: './specs/full-stack',
      dependencies: ['full-stack-setup'],
      fullyParallel: false,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: `http://127.0.0.1:${E2E_PORTS.frontendFullStack}`,
      },
    },
    {
      name: 'mocked-setup',
      testDir: './runtime',
      testMatch: /mocked\.setup\.ts/,
      teardown: 'mocked-teardown',
    },
    {
      name: 'mocked-teardown',
      testDir: './runtime',
      testMatch: /mocked\.teardown\.ts/,
    },
    {
      name: 'full-stack-setup',
      testDir: './runtime',
      testMatch: /full-stack\.setup\.ts/,
      teardown: 'full-stack-teardown',
      timeout: 180_000,
    },
    {
      name: 'full-stack-teardown',
      testDir: './runtime',
      testMatch: /full-stack\.teardown\.ts/,
      timeout: 60_000,
    },
  ],
});
