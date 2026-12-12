import { Injectable } from '@nestjs/common';
import { SystemSettings } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';

const GLOBAL_SETTINGS_ID = 'global';

@Injectable()
export class SystemSettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async ensureGlobalSettings(tx?: TransactionContext): Promise<SystemSettings> {
    const db = resolveDbClient(this.prisma, tx);
    return db.systemSettings.upsert({
      where: { id: GLOBAL_SETTINGS_ID },
      update: {},
      create: { id: GLOBAL_SETTINGS_ID },
    });
  }
}
