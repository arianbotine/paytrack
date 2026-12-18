import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from './prisma-client';
import { closeSharedPool, createPrismaAdapter } from './prisma-adapter.factory';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    const adapter = createPrismaAdapter();

    super({
      adapter,
      log:
        process.env.NODE_ENV === 'development'
          ? ['query', 'error', 'warn']
          : ['error'],
    });
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.$disconnect();
    } finally {
      await closeSharedPool();
    }
  }
}
