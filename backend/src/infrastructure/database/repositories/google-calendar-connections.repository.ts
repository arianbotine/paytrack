import { Injectable } from '@nestjs/common';
import {
  CalendarReminderMethod,
  GoogleCalendarConnectionStatus,
  UserGoogleCalendarConnection,
} from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

export interface UpsertGoogleCalendarConnectionData {
  userId: string;
  googleEmail?: string | null;
  encryptedAccessToken: string;
  encryptedRefreshToken: string;
  tokenExpiresAt?: Date | null;
  calendarId: string;
  calendarName?: string;
  timeZone?: string;
}

export interface UpdateGoogleCalendarPreferencesData {
  calendarName?: string;
  calendarColor?: string | null;
  timeZone?: string;
  defaultReminderHour?: string;
  defaultOffsetsMinutes?: number[];
  defaultMethod?: CalendarReminderMethod;
  autoEnableOnCreate?: boolean;
}

export interface UpdateGoogleCalendarTokensData {
  encryptedAccessToken: string;
  encryptedRefreshToken?: string;
  tokenExpiresAt?: Date | null;
  status?: GoogleCalendarConnectionStatus;
  lastError?: string | null;
}

@Injectable()
export class GoogleCalendarConnectionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(
    userId: string,
    tx?: TransactionContext
  ): Promise<UserGoogleCalendarConnection | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.userGoogleCalendarConnection.findUnique({
      where: { userId },
    });
  }

  async findByUserIds(
    userIds: string[],
    tx?: TransactionContext
  ): Promise<UserGoogleCalendarConnection[]> {
    if (userIds.length === 0) return [];
    const db = resolveDbClient(this.prisma, tx);
    return db.userGoogleCalendarConnection.findMany({
      where: { userId: { in: userIds } },
    });
  }

  async upsert(
    data: UpsertGoogleCalendarConnectionData,
    tx?: TransactionContext
  ): Promise<UserGoogleCalendarConnection> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userGoogleCalendarConnection.upsert({
        where: { userId: data.userId },
        create: {
          userId: data.userId,
          googleEmail: data.googleEmail ?? null,
          encryptedAccessToken: data.encryptedAccessToken,
          encryptedRefreshToken: data.encryptedRefreshToken,
          tokenExpiresAt: data.tokenExpiresAt ?? null,
          calendarId: data.calendarId,
          ...(data.calendarName ? { calendarName: data.calendarName } : {}),
          timeZone: data.timeZone ?? 'America/Sao_Paulo',
          status: GoogleCalendarConnectionStatus.ACTIVE,
          lastError: null,
        },
        update: {
          googleEmail: data.googleEmail ?? null,
          encryptedAccessToken: data.encryptedAccessToken,
          encryptedRefreshToken: data.encryptedRefreshToken,
          tokenExpiresAt: data.tokenExpiresAt ?? null,
          calendarId: data.calendarId,
          ...(data.calendarName ? { calendarName: data.calendarName } : {}),
          ...(data.timeZone ? { timeZone: data.timeZone } : {}),
          status: GoogleCalendarConnectionStatus.ACTIVE,
          lastError: null,
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Conexão Google Calendar');
    }
  }

  async updateTokens(
    userId: string,
    data: UpdateGoogleCalendarTokensData,
    tx?: TransactionContext
  ): Promise<UserGoogleCalendarConnection> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userGoogleCalendarConnection.update({
        where: { userId },
        data: {
          encryptedAccessToken: data.encryptedAccessToken,
          ...(data.encryptedRefreshToken !== undefined
            ? { encryptedRefreshToken: data.encryptedRefreshToken }
            : {}),
          ...(data.tokenExpiresAt !== undefined
            ? { tokenExpiresAt: data.tokenExpiresAt }
            : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.lastError !== undefined
            ? { lastError: data.lastError }
            : {}),
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Conexão Google Calendar');
    }
  }

  async updateCalendarId(
    userId: string,
    calendarId: string,
    tx?: TransactionContext
  ): Promise<UserGoogleCalendarConnection> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userGoogleCalendarConnection.update({
        where: { userId },
        data: { calendarId },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Conexão Google Calendar');
    }
  }

  async updateCalendarName(
    userId: string,
    calendarName: string,
    tx?: TransactionContext
  ): Promise<UserGoogleCalendarConnection> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userGoogleCalendarConnection.update({
        where: { userId },
        data: { calendarName },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Conexão Google Calendar');
    }
  }

  async updatePreferences(
    userId: string,
    data: UpdateGoogleCalendarPreferencesData,
    tx?: TransactionContext
  ): Promise<UserGoogleCalendarConnection> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userGoogleCalendarConnection.update({
        where: { userId },
        data,
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Preferências Google Calendar');
    }
  }

  async markStatus(
    userId: string,
    status: GoogleCalendarConnectionStatus,
    lastError: string | null,
    tx?: TransactionContext
  ): Promise<UserGoogleCalendarConnection> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userGoogleCalendarConnection.update({
        where: { userId },
        data: { status, lastError },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Conexão Google Calendar');
    }
  }

  async deleteByUserId(userId: string, tx?: TransactionContext): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.userGoogleCalendarConnection.deleteMany({
      where: { userId },
    });
  }
}
