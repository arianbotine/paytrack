import { Injectable } from '@nestjs/common';
import { SystemSettingsRepository } from '../../infrastructure/database';
import {
  SystemSettingsResponseDto,
  UpdateSystemSettingsDto,
} from './dto/system-settings.dto';

@Injectable()
export class SystemSettingsService {
  constructor(
    private readonly systemSettingsRepository: SystemSettingsRepository
  ) {}

  async getSettings(): Promise<SystemSettingsResponseDto> {
    await this.systemSettingsRepository.ensureGlobalSettings();
    return {};
  }

  async updateSettings(
    _payload: UpdateSystemSettingsDto
  ): Promise<SystemSettingsResponseDto> {
    await this.systemSettingsRepository.ensureGlobalSettings();
    return {};
  }
}
