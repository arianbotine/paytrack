import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import {
  SystemSettingsResponseDto,
  UpdateSystemSettingsDto,
} from './dto/system-settings.dto';

const GLOBAL_SETTINGS_ID = 'global';

@Injectable()
export class SystemSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings(): Promise<SystemSettingsResponseDto> {
    await this.prisma.systemSettings.upsert({
      where: { id: GLOBAL_SETTINGS_ID },
      update: {},
      create: {
        id: GLOBAL_SETTINGS_ID,
      },
    });

    return {};
  }

  async updateSettings(
    _payload: UpdateSystemSettingsDto
  ): Promise<SystemSettingsResponseDto> {
    await this.prisma.systemSettings.upsert({
      where: { id: GLOBAL_SETTINGS_ID },
      update: {},
      create: {
        id: GLOBAL_SETTINGS_ID,
      },
    });

    return {};
  }
}
