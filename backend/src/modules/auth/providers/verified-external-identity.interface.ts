import { AuthProvider } from '../../../infrastructure/database/prisma-client';

export interface VerifiedExternalIdentity {
  provider: AuthProvider;
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  name?: string | null;
}
