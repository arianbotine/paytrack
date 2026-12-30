import { resolve } from 'node:path';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const rootDir = import.meta.dirname;

export default defineConfig({
  oxc: false,
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    alias: [
      { find: /^@\/(.*)$/, replacement: resolve(rootDir, 'src/$1') },
      {
        find: /^@modules\/(.*)$/,
        replacement: resolve(rootDir, 'src/modules/$1'),
      },
      {
        find: /^@shared\/(.*)$/,
        replacement: resolve(rootDir, 'src/shared/$1'),
      },
      {
        find: /^@infrastructure\/(.*)$/,
        replacement: resolve(rootDir, 'src/infrastructure/$1'),
      },
    ],
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
    },
  },
});
