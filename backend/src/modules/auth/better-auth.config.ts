import { betterAuth } from 'better-auth';
import {
  createBetterAuthPrismaAdapter,
  syncBetterAuthUserToApp,
} from '../../infrastructure/database/better-auth-database.adapter';

/**
 * Instância do better-auth dedicada exclusivamente ao fluxo OAuth social.
 * Usa tabelas com prefixo "ba_" para não conflitar com as tabelas existentes.
 * Rota base: /api/auth-social (separado do /api/auth do NestJS).
 *
 * Após o callback OAuth, o frontend chama o endpoint bridge NestJS
 * POST /api/auth/google/token que converte a sessão better-auth no JWT
 * existente da aplicação — mantendo 100% de compatibilidade.
 */
export const socialAuth = betterAuth({
  baseURL: process.env.API_URL || 'http://localhost:3000',
  basePath: '/api/auth-social',

  trustedOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map(o => o.trim())
    .filter(Boolean),

  database: createBetterAuthPrismaAdapter(),

  user: { modelName: 'baUser' },
  session: { modelName: 'baSession' },
  account: { modelName: 'baAccount' },
  verification: { modelName: 'baVerification' },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      prompt: 'select_account',
    },
  },

  databaseHooks: {
    user: {
      create: {
        after: async baUser => {
          await syncBetterAuthUserToApp({
            email: baUser.email,
            name: baUser.name,
          });
        },
      },
    },
  },
});
