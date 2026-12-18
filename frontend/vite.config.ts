import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: /^@mui\/icons-material\/(?!esm\/)(.+)$/,
        replacement: '@mui/icons-material/esm/$1',
      },
      { find: '@', replacement: resolve(import.meta.dirname, './src') },
      {
        find: '@components',
        replacement: resolve(import.meta.dirname, './src/shared/components'),
      },
      {
        find: '@hooks',
        replacement: resolve(import.meta.dirname, './src/shared/hooks'),
      },
      { find: '@lib', replacement: resolve(import.meta.dirname, './src/lib') },
      {
        find: '@features',
        replacement: resolve(import.meta.dirname, './src/features'),
      },
    ],
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-mui-icons',
              test: /[\\/]node_modules[\\/]@mui[\\/]icons-material[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-mui-x',
              test: /[\\/]node_modules[\\/]@mui[\\/]x-date-pickers[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-mui-core',
              test: /[\\/]node_modules[\\/](@mui[\\/]material|@emotion[\\/](react|styled))[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-data',
              test: /[\\/]node_modules[\\/](@tanstack[\\/]react-query|react-hook-form|@hookform[\\/]resolvers|zod|zustand|axios)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-charts',
              test: /[\\/]node_modules[\\/]recharts[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-animation',
              test: /[\\/]node_modules[\\/]framer-motion[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-date',
              test: /[\\/]node_modules[\\/]date-fns[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
});
