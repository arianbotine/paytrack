import { resolve } from 'node:path';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const rootDir = import.meta.dirname;

export default defineConfig({
  oxc: false,
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    alias: [{ find: /^@\/(.*)$/, replacement: resolve(rootDir, 'src/$1') }],
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.e2e-spec.ts'],
    setupFiles: ['tests/helpers/e2e-env.ts'],
    globalSetup: ['tests/helpers/global-setup.ts'],
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
