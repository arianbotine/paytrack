import { Injectable } from '@nestjs/common';
import {
  Prisma,
  SupportTicketAuthorRole,
  SupportTicketDecision,
  SupportTicketDecisionReason,
  SupportTicketStage,
  SupportTicketStatus,
  SupportTicketType,
} from '../prisma-client';
import { PrismaService } from '../prisma.service';

export const supportTicketSummaryInclude = {
  createdByUser: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  organization: {
    select: {
      id: true,
      name: true,
    },
  },
  respondedByAdmin: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} satisfies Prisma.SupportTicketInclude;

export const supportTicketDetailInclude = {
  ...supportTicketSummaryInclude,
  entries: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      authorUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  },
} satisfies Prisma.SupportTicketInclude;

export type SupportTicketSummaryRecord = Prisma.SupportTicketGetPayload<{
  include: typeof supportTicketSummaryInclude;
}>;

export type SupportTicketDetailRecord = Prisma.SupportTicketGetPayload<{
  include: typeof supportTicketDetailInclude;
}>;

export interface CreateSupportTicketInput {
  type: SupportTicketType;
  subject: string;
  description: string;
  relatedMenus?: string[];
  createdByUserId: string;
  organizationId?: string;
}

export interface ListUserTicketsFilter {
  createdByUserId: string;
  status?: SupportTicketStatus;
  type?: SupportTicketType;
  skip: number;
  take: number;
}

export type AdminTicketQueue =
  | 'PENDING_ADMIN'
  | 'WAITING_USER'
  | 'CLOSED'
  | 'ALL';

export interface ListAdminTicketsFilter {
  queue?: AdminTicketQueue;
  type?: SupportTicketType;
  decision?: SupportTicketDecision;
  organizationId?: string;
  search?: string;
  skip: number;
  take: number;
}

export interface TransitionSupportTicketInput {
  ticketId: string;
  expectedStatus?: SupportTicketStatus;
  excludeStatus?: SupportTicketStatus;
  nextStatus: SupportTicketStatus;
  stage: SupportTicketStage;
  authorRole: SupportTicketAuthorRole;
  authorUserId: string;
  content: string;
  decision?: SupportTicketDecision;
  decisionReason?: SupportTicketDecisionReason;
  respondedByAdminId?: string;
  closedAt?: Date;
}

@Injectable()
export class SupportTicketsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createWithOpeningEntry(
    input: CreateSupportTicketInput
  ): Promise<SupportTicketDetailRecord> {
    return this.prisma.supportTicket.create({
      data: {
        type: input.type,
        status: SupportTicketStatus.OPEN,
        subject: input.subject,
        relatedMenus: input.relatedMenus ?? [],
        createdByUserId: input.createdByUserId,
        organizationId: input.organizationId ?? null,
        entries: {
          create: {
            stage: SupportTicketStage.OPENING,
            authorRole: SupportTicketAuthorRole.USER,
            authorUserId: input.createdByUserId,
            content: input.description,
          },
        },
      },
      include: supportTicketDetailInclude,
    });
  }

  async findById(id: string): Promise<SupportTicketDetailRecord | null> {
    return this.prisma.supportTicket.findUnique({
      where: { id },
      include: supportTicketDetailInclude,
    });
  }

  async findManyForUser(
    filter: ListUserTicketsFilter
  ): Promise<{ items: SupportTicketSummaryRecord[]; total: number }> {
    const where: Prisma.SupportTicketWhereInput = {
      createdByUserId: filter.createdByUserId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.type ? { type: filter.type } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        include: supportTicketSummaryInclude,
        orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
        skip: filter.skip,
        take: filter.take,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);

    return { items, total };
  }

  async getUserSummary(createdByUserId: string) {
    const [total, openCount, waitingUserReplyCount, waitingAdminFinalCount, closedCount] =
      await this.prisma.$transaction([
        this.prisma.supportTicket.count({ where: { createdByUserId } }),
        this.prisma.supportTicket.count({
          where: { createdByUserId, status: SupportTicketStatus.OPEN },
        }),
        this.prisma.supportTicket.count({
          where: {
            createdByUserId,
            status: SupportTicketStatus.WAITING_USER_REPLY,
          },
        }),
        this.prisma.supportTicket.count({
          where: {
            createdByUserId,
            status: SupportTicketStatus.WAITING_ADMIN_FINAL,
          },
        }),
        this.prisma.supportTicket.count({
          where: { createdByUserId, status: SupportTicketStatus.CLOSED },
        }),
      ]);

    return {
      total,
      openCount,
      waitingUserReplyCount,
      waitingAdminFinalCount,
      closedCount,
    };
  }

  async findManyForAdmin(
    filter: ListAdminTicketsFilter
  ): Promise<{ items: SupportTicketSummaryRecord[]; total: number }> {
    const where = this.buildAdminWhere(filter);

    const [items, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        include: supportTicketSummaryInclude,
        orderBy:
          filter.queue === 'PENDING_ADMIN'
            ? [{ updatedAt: 'asc' }, { createdAt: 'asc' }]
            : [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
        skip: filter.skip,
        take: filter.take,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);

    return { items, total };
  }

  async getAdminSummary() {
    const [openCount, waitingAdminFinalCount, waitingUserCount, closedCount] =
      await this.prisma.$transaction([
        this.prisma.supportTicket.count({
          where: { status: SupportTicketStatus.OPEN },
        }),
        this.prisma.supportTicket.count({
          where: { status: SupportTicketStatus.WAITING_ADMIN_FINAL },
        }),
        this.prisma.supportTicket.count({
          where: { status: SupportTicketStatus.WAITING_USER_REPLY },
        }),
        this.prisma.supportTicket.count({
          where: { status: SupportTicketStatus.CLOSED },
        }),
      ]);

    return {
      pendingAdminCount: openCount + waitingAdminFinalCount,
      openCount,
      waitingAdminFinalCount,
      waitingUserCount,
      closedCount,
    };
  }

  async transitionWithEntry(
    input: TransitionSupportTicketInput
  ): Promise<SupportTicketDetailRecord | null> {
    return this.prisma.$transaction(async tx => {
      const updated = await tx.supportTicket.updateMany({
        where: {
          id: input.ticketId,
          ...(input.expectedStatus !== undefined
            ? { status: input.expectedStatus }
            : input.excludeStatus !== undefined
              ? { status: { not: input.excludeStatus } }
              : {}),
        },
        data: {
          status: input.nextStatus,
          ...(input.decision !== undefined ? { decision: input.decision } : {}),
          ...(input.decisionReason !== undefined
            ? { decisionReason: input.decisionReason }
            : {}),
          ...(input.respondedByAdminId !== undefined
            ? { respondedByAdminId: input.respondedByAdminId }
            : {}),
          ...(input.closedAt !== undefined ? { closedAt: input.closedAt } : {}),
        },
      });

      if (updated.count === 0) {
        return null;
      }

      await tx.supportTicketEntry.create({
        data: {
          ticketId: input.ticketId,
          stage: input.stage,
          authorRole: input.authorRole,
          authorUserId: input.authorUserId,
          content: input.content,
        },
      });

      return tx.supportTicket.findUnique({
        where: { id: input.ticketId },
        include: supportTicketDetailInclude,
      });
    });
  }

  private buildAdminWhere(
    filter: ListAdminTicketsFilter
  ): Prisma.SupportTicketWhereInput {
    const where: Prisma.SupportTicketWhereInput = {};

    if (filter.queue === 'PENDING_ADMIN') {
      where.status = {
        in: [SupportTicketStatus.OPEN, SupportTicketStatus.WAITING_ADMIN_FINAL],
      };
    } else if (filter.queue === 'WAITING_USER') {
      where.status = SupportTicketStatus.WAITING_USER_REPLY;
    } else if (filter.queue === 'CLOSED') {
      where.status = SupportTicketStatus.CLOSED;
    }

    if (filter.type) {
      where.type = filter.type;
    }

    if (filter.decision) {
      where.decision = filter.decision;
    }

    if (filter.organizationId) {
      where.organizationId = filter.organizationId;
    }

    const trimmedSearch = filter.search?.trim();
    if (trimmedSearch) {
      const protocolDigits = trimmedSearch.replace(/^#?TK-/i, '');
      const parsedProtocol = /^\d+$/.test(protocolDigits)
        ? Number.parseInt(protocolDigits, 10)
        : null;

      where.OR = [
        { subject: { contains: trimmedSearch, mode: 'insensitive' } },
        {
          createdByUser: {
            name: { contains: trimmedSearch, mode: 'insensitive' },
          },
        },
        {
          createdByUser: {
            email: { contains: trimmedSearch, mode: 'insensitive' },
          },
        },
        ...(parsedProtocol !== null && Number.isSafeInteger(parsedProtocol)
          ? [{ protocolNumber: parsedProtocol }]
          : []),
      ];
    }

    return where;
  }
}
