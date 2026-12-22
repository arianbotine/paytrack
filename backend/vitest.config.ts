import { resolve } from 'node:path';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  oxc: false,
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    alias: [
      { find: /^@\/(.*)$/, replacement: resolve(__dirname, 'src/$1') },
      {
        find: /^@modules\/(.*)$/,
        replacement: resolve(__dirname, 'src/modules/$1'),
      },
      {
        find: /^@shared\/(.*)$/,
        replacement: resolve(__dirname, 'src/shared/$1'),
      },
      {
        find: /^@infrastructure\/(.*)$/,
        replacement: resolve(__dirname, 'src/infrastructure/$1'),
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
