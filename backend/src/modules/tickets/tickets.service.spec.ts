import { beforeEach, describe, expect, it, vi, type Mocked } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  SupportTicketAuthorRole,
  SupportTicketDecision,
  SupportTicketDecisionReason,
  SupportTicketStage,
  SupportTicketStatus,
  SupportTicketType,
} from '../../infrastructure/database/prisma-client';
import {
  SupportTicketDetailRecord,
  SupportTicketsRepository,
} from '../../infrastructure/database/repositories/support-tickets.repository';
import { JwtPayload } from '../auth/dto/auth.dto';
import {
  AdminFinalDecisionAction,
  AdminFirstResponseAction,
} from './tickets.constants';
import { TicketsService } from './tickets.service';

const baseUser: JwtPayload = {
  sub: 'user-1',
  email: 'carla@empresa.com',
  organizationId: 'org-alpha',
  role: 'OWNER',
  isSystemAdmin: false,
};

const otherUser: JwtPayload = {
  sub: 'user-2',
  email: 'roberto@empresa.com',
  organizationId: 'org-alpha',
  role: 'ACCOUNTANT',
  isSystemAdmin: false,
};

const adminUser: JwtPayload = {
  sub: 'admin-1',
  email: 'admin@paytrack.com',
  isSystemAdmin: true,
};

function makeTicket(
  overrides: Partial<SupportTicketDetailRecord> = {}
): SupportTicketDetailRecord {
  const now = new Date('2026-12-30T11:00:00.000Z');
  return {
    id: 'ticket-1',
    protocolNumber: 1,
    type: SupportTicketType.BUG,
    status: SupportTicketStatus.OPEN,
    subject: 'Erro no filtro',
    relatedMenus: ['payables', 'reports'],
    decision: null,
    decisionReason: null,
    createdByUserId: baseUser.sub,
    organizationId: 'org-alpha',
    respondedByAdminId: null,
    closedAt: null,
    createdAt: now,
    updatedAt: now,
    createdByUser: {
      id: baseUser.sub,
      name: 'Carla',
      email: baseUser.email,
    },
    organization: {
      id: 'org-alpha',
      name: 'Empresa Alpha',
    },
    respondedByAdmin: null,
    entries: [
      {
        id: 'entry-1',
        ticketId: 'ticket-1',
        stage: SupportTicketStage.OPENING,
        authorRole: SupportTicketAuthorRole.USER,
        authorUserId: baseUser.sub,
        content: 'Descrição inicial do bug.',
        createdAt: now,
        authorUser: {
          id: baseUser.sub,
          name: 'Carla',
          email: baseUser.email,
        },
      },
    ],
    ...overrides,
  };
}

describe('TicketsService', () => {
  let service: TicketsService;
  let repo: Mocked<SupportTicketsRepository>;

  beforeEach(() => {
    repo = {
      createWithOpeningEntry: vi.fn(),
      findById: vi.fn(),
      findManyForUser: vi.fn(),
      getUserSummary: vi.fn(),
      findManyForAdmin: vi.fn(),
      getAdminSummary: vi.fn(),
      transitionWithEntry: vi.fn(),
    } as unknown as Mocked<SupportTicketsRepository>;

    service = new TicketsService(repo);
  });

  it('cria ticket derivando autor e organização do contexto autenticado', async () => {
    repo.createWithOpeningEntry.mockResolvedValue(makeTicket());

    const result = await service.createTicket(baseUser, {
      type: SupportTicketType.BUG,
      subject: 'Erro no filtro',
      description: 'Descrição inicial do bug.',
      relatedMenus: ['payables', 'reports'],
    });

    expect(repo.createWithOpeningEntry).toHaveBeenCalledWith({
      type: SupportTicketType.BUG,
      subject: 'Erro no filtro',
      description: 'Descrição inicial do bug.',
      relatedMenus: ['payables', 'reports'],
      createdByUserId: baseUser.sub,
      organizationId: baseUser.organizationId,
    });
    expect(result.protocolCode).toBe('TK-0001');
    expect(result.status).toBe(SupportTicketStatus.OPEN);
  });

  it('bloqueia leitura de ticket de outro usuário mesmo da mesma organização', async () => {
    repo.findById.mockResolvedValue(makeTicket({ createdByUserId: baseUser.sub }));

    await expect(service.getUserTicketById(otherUser, 'ticket-1')).rejects.toThrow(
      ForbiddenException
    );
  });

  it('lança NotFoundException quando ticket não existe', async () => {
    repo.findById.mockResolvedValue(null);

    await expect(service.getUserTicketById(baseUser, 'missing')).rejects.toThrow(
      NotFoundException
    );
  });

  it('permite admin pedir esclarecimento na 1ª resposta sem decisão', async () => {
    repo.findById.mockResolvedValue(makeTicket());
    repo.transitionWithEntry.mockResolvedValue(
      makeTicket({
        status: SupportTicketStatus.WAITING_USER_REPLY,
        respondedByAdminId: adminUser.sub,
      })
    );

    const result = await service.adminRespond(adminUser, 'ticket-1', {
      action: AdminFirstResponseAction.REQUEST_CLARIFICATION,
      content: 'Pode enviar os passos para reproduzir?',
    });

    expect(repo.transitionWithEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedStatus: SupportTicketStatus.OPEN,
        nextStatus: SupportTicketStatus.WAITING_USER_REPLY,
        stage: SupportTicketStage.ADMIN_RESPONSE,
        authorRole: SupportTicketAuthorRole.ADMIN,
      })
    );
    expect(result.status).toBe(SupportTicketStatus.WAITING_USER_REPLY);
    expect(result.decision).toBeNull();
  });

  it('encerra imediatamente quando admin acata na 1ª resposta', async () => {
    repo.findById.mockResolvedValue(makeTicket());
    repo.transitionWithEntry.mockResolvedValue(
      makeTicket({
        status: SupportTicketStatus.CLOSED,
        decision: SupportTicketDecision.ACCEPTED,
        decisionReason: SupportTicketDecisionReason.BUG_CONFIRMED,
        closedAt: new Date('2026-12-30T12:00:00.000Z'),
      })
    );

    const result = await service.adminRespond(adminUser, 'ticket-1', {
      action: AdminFirstResponseAction.ACCEPT,
      decisionReason: SupportTicketDecisionReason.BUG_CONFIRMED,
      content: 'Bug confirmado e priorizado.',
    });

    expect(repo.transitionWithEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        nextStatus: SupportTicketStatus.CLOSED,
        decision: SupportTicketDecision.ACCEPTED,
        decisionReason: SupportTicketDecisionReason.BUG_CONFIRMED,
      })
    );
    expect(result.status).toBe(SupportTicketStatus.CLOSED);
    expect(result.decision).toBe(SupportTicketDecision.ACCEPTED);
  });

  it('rejeita motivo incompatível com a decisão', async () => {
    repo.findById.mockResolvedValue(makeTicket());

    await expect(
      service.adminRespond(adminUser, 'ticket-1', {
        action: AdminFirstResponseAction.ACCEPT,
        decisionReason: SupportTicketDecisionReason.OUT_OF_SCOPE,
        content: 'Tentativa inválida.',
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('permite réplica única do autor apenas em WAITING_USER_REPLY', async () => {
    repo.findById.mockResolvedValue(
      makeTicket({ status: SupportTicketStatus.WAITING_USER_REPLY })
    );
    repo.transitionWithEntry.mockResolvedValue(
      makeTicket({ status: SupportTicketStatus.WAITING_ADMIN_FINAL })
    );

    const result = await service.replyToTicket(baseUser, 'ticket-1', {
      content: 'Acontece ao filtrar por mês inteiro.',
    });

    expect(result.status).toBe(SupportTicketStatus.WAITING_ADMIN_FINAL);
  });

  it('bloqueia réplica quando ticket está OPEN ou CLOSED', async () => {
    repo.findById.mockResolvedValue(
      makeTicket({ status: SupportTicketStatus.OPEN })
    );
    await expect(
      service.replyToTicket(baseUser, 'ticket-1', { content: 'Teste' })
    ).rejects.toThrow(ConflictException);

    repo.findById.mockResolvedValue(
      makeTicket({ status: SupportTicketStatus.CLOSED })
    );
    await expect(
      service.replyToTicket(baseUser, 'ticket-1', { content: 'Teste' })
    ).rejects.toThrow(ConflictException);
  });

  it('encerra definitivamente na tréplica final com decisão obrigatória', async () => {
    repo.findById.mockResolvedValue(
      makeTicket({ status: SupportTicketStatus.WAITING_ADMIN_FINAL })
    );
    repo.transitionWithEntry.mockResolvedValue(
      makeTicket({
        status: SupportTicketStatus.CLOSED,
        decision: SupportTicketDecision.REJECTED,
        decisionReason: SupportTicketDecisionReason.EXPECTED_BEHAVIOR,
        closedAt: new Date('2026-12-30T13:00:00.000Z'),
      })
    );

    const result = await service.adminFinalResponse(adminUser, 'ticket-1', {
      action: AdminFinalDecisionAction.REJECT,
      decisionReason: SupportTicketDecisionReason.EXPECTED_BEHAVIOR,
      content: 'Esse é o comportamento esperado do filtro.',
    });

    expect(repo.transitionWithEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedStatus: SupportTicketStatus.WAITING_ADMIN_FINAL,
        nextStatus: SupportTicketStatus.CLOSED,
        stage: SupportTicketStage.ADMIN_FINAL_RESPONSE,
        decision: SupportTicketDecision.REJECTED,
        decisionReason: SupportTicketDecisionReason.EXPECTED_BEHAVIOR,
      })
    );
    expect(result.status).toBe(SupportTicketStatus.CLOSED);
  });

  it('permite autor encerrar ticket próprio em OPEN, WAITING_USER_REPLY e WAITING_ADMIN_FINAL', async () => {
    const activeStatuses = [
      SupportTicketStatus.OPEN,
      SupportTicketStatus.WAITING_USER_REPLY,
      SupportTicketStatus.WAITING_ADMIN_FINAL,
    ];

    for (const status of activeStatuses) {
      repo.findById.mockResolvedValueOnce(makeTicket({ status }));
      repo.transitionWithEntry.mockResolvedValueOnce(
        makeTicket({
          status: SupportTicketStatus.CLOSED,
          decision: SupportTicketDecision.CANCELLED,
          decisionReason: SupportTicketDecisionReason.CANCELLED_BY_USER,
          closedAt: new Date('2026-12-30T14:00:00.000Z'),
        })
      );

      const result = await service.closeTicket(baseUser, 'ticket-1', {
        content: 'Já entendi como funciona.',
      });

      expect(repo.transitionWithEntry).toHaveBeenLastCalledWith(
        expect.objectContaining({
          ticketId: 'ticket-1',
          excludeStatus: SupportTicketStatus.CLOSED,
          nextStatus: SupportTicketStatus.CLOSED,
          stage: SupportTicketStage.USER_CANCELLATION,
          authorRole: SupportTicketAuthorRole.USER,
          authorUserId: baseUser.sub,
          decision: SupportTicketDecision.CANCELLED,
          decisionReason: SupportTicketDecisionReason.CANCELLED_BY_USER,
          content: 'Já entendi como funciona.',
        })
      );
      expect(result.status).toBe(SupportTicketStatus.CLOSED);
      expect(result.decision).toBe(SupportTicketDecision.CANCELLED);
      expect(result.decisionReason).toBe(
        SupportTicketDecisionReason.CANCELLED_BY_USER
      );
    }
  });

  it('bloqueia encerramento por outro usuário com ForbiddenException', async () => {
    repo.findById.mockResolvedValue(makeTicket({ createdByUserId: baseUser.sub }));

    await expect(
      service.closeTicket(otherUser, 'ticket-1', {
        content: 'Tentativa indevida.',
      })
    ).rejects.toThrow(ForbiddenException);
  });

  it('lança NotFoundException ao tentar encerrar ticket inexistente', async () => {
    repo.findById.mockResolvedValue(null);

    await expect(
      service.closeTicket(baseUser, 'missing', { content: 'Encerrar.' })
    ).rejects.toThrow(NotFoundException);
  });

  it('bloqueia encerramento quando ticket já está CLOSED ou houve corrida', async () => {
    repo.findById.mockResolvedValueOnce(
      makeTicket({ status: SupportTicketStatus.CLOSED })
    );
    await expect(
      service.closeTicket(baseUser, 'ticket-1', { content: 'Encerrar.' })
    ).rejects.toThrow(ConflictException);

    repo.findById.mockResolvedValueOnce(
      makeTicket({ status: SupportTicketStatus.OPEN })
    );
    repo.transitionWithEntry.mockResolvedValueOnce(null);
    await expect(
      service.closeTicket(baseUser, 'ticket-1', { content: 'Encerrar.' })
    ).rejects.toThrow(ConflictException);
  });

  it('impede admin usar motivo CANCELLED_BY_USER ao acatar ou recusar', async () => {
    repo.findById.mockResolvedValue(makeTicket({ status: SupportTicketStatus.OPEN }));

    await expect(
      service.adminRespond(adminUser, 'ticket-1', {
        action: AdminFirstResponseAction.REJECT,
        decisionReason: SupportTicketDecisionReason.CANCELLED_BY_USER,
        content: 'Tentativa inválida.',
      })
    ).rejects.toThrow(BadRequestException);

    repo.findById.mockResolvedValue(
      makeTicket({ status: SupportTicketStatus.WAITING_ADMIN_FINAL })
    );

    await expect(
      service.adminFinalResponse(adminUser, 'ticket-1', {
        action: AdminFinalDecisionAction.ACCEPT,
        decisionReason: SupportTicketDecisionReason.CANCELLED_BY_USER,
        content: 'Tentativa inválida.',
      })
    ).rejects.toThrow(BadRequestException);
  });
});
