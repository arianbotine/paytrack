import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  SupportTicketAuthorRole,
  SupportTicketDecision,
  SupportTicketDecisionReason,
  SupportTicketStage,
  SupportTicketStatus,
} from '../../infrastructure/database/prisma-client';
import {
  SupportTicketDetailRecord,
  SupportTicketSummaryRecord,
  SupportTicketsRepository,
} from '../../infrastructure/database/repositories/support-tickets.repository';
import { JwtPayload } from '../auth/dto/auth.dto';
import {
  AdminFinalResponseTicketDto,
  AdminRespondTicketDto,
  CloseTicketDto,
  CreateTicketDto,
  ListAdminTicketsQueryDto,
  ListUserTicketsQueryDto,
  PaginatedTicketsResponseDto,
  ReplyTicketDto,
  TicketDetailResponseDto,
  TicketSummaryResponseDto,
} from './dto/ticket.dto';
import {
  AdminFinalDecisionAction,
  AdminFirstResponseAction,
  formatProtocolCode,
  isDecisionReasonCompatible,
} from './tickets.constants';

@Injectable()
export class TicketsService {
  constructor(
    private readonly supportTicketsRepository: SupportTicketsRepository
  ) {}

  async createTicket(
    user: JwtPayload,
    dto: CreateTicketDto
  ): Promise<TicketDetailResponseDto> {
    const ticket = await this.supportTicketsRepository.createWithOpeningEntry({
      type: dto.type,
      subject: dto.subject,
      description: dto.description,
      relatedMenus: dto.relatedMenus ?? [],
      createdByUserId: user.sub,
      organizationId: user.organizationId,
    });

    return this.toDetailDto(ticket);
  }

  async listUserTickets(
    user: JwtPayload,
    query: ListUserTicketsQueryDto
  ): Promise<PaginatedTicketsResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const { items, total } = await this.supportTicketsRepository.findManyForUser({
      createdByUserId: user.sub,
      status: query.status,
      type: query.type,
      skip,
      take: limit,
    });

    return {
      items: items.map(item => this.toSummaryDto(item)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getUserSummary(user: JwtPayload) {
    return this.supportTicketsRepository.getUserSummary(user.sub);
  }

  async getUserTicketById(
    user: JwtPayload,
    ticketId: string
  ): Promise<TicketDetailResponseDto> {
    const ticket = await this.supportTicketsRepository.findById(ticketId);

    if (!ticket) {
      throw new NotFoundException('Ticket não encontrado.');
    }

    if (ticket.createdByUserId !== user.sub) {
      throw new ForbiddenException('Você não tem permissão para acessar este ticket.');
    }

    return this.toDetailDto(ticket);
  }

  async replyToTicket(
    user: JwtPayload,
    ticketId: string,
    dto: ReplyTicketDto
  ): Promise<TicketDetailResponseDto> {
    const existing = await this.supportTicketsRepository.findById(ticketId);

    if (!existing) {
      throw new NotFoundException('Ticket não encontrado.');
    }

    if (existing.createdByUserId !== user.sub) {
      throw new ForbiddenException('Você não tem permissão para responder a este ticket.');
    }

    if (existing.status === SupportTicketStatus.CLOSED) {
      throw new ConflictException('Este ticket já está encerrado e não aceita novas mensagens.');
    }

    if (existing.status !== SupportTicketStatus.WAITING_USER_REPLY) {
      throw new ConflictException(
        'Não é possível enviar réplica neste momento. Aguarde a resposta do administrador.'
      );
    }

    const updated = await this.supportTicketsRepository.transitionWithEntry({
      ticketId,
      expectedStatus: SupportTicketStatus.WAITING_USER_REPLY,
      nextStatus: SupportTicketStatus.WAITING_ADMIN_FINAL,
      stage: SupportTicketStage.USER_REPLY,
      authorRole: SupportTicketAuthorRole.USER,
      authorUserId: user.sub,
      content: dto.content,
    });

    if (!updated) {
      throw new ConflictException(
        'Não foi possível registrar sua réplica porque o estado do ticket foi alterado.'
      );
    }

    return this.toDetailDto(updated);
  }

  async closeTicket(
    user: JwtPayload,
    ticketId: string,
    dto: CloseTicketDto
  ): Promise<TicketDetailResponseDto> {
    const existing = await this.supportTicketsRepository.findById(ticketId);

    if (!existing) {
      throw new NotFoundException('Ticket não encontrado.');
    }

    if (existing.createdByUserId !== user.sub) {
      throw new ForbiddenException(
        'Você não tem permissão para encerrar este ticket.'
      );
    }

    if (existing.status === SupportTicketStatus.CLOSED) {
      throw new ConflictException(
        'Este ticket já está encerrado.'
      );
    }

    const updated = await this.supportTicketsRepository.transitionWithEntry({
      ticketId,
      excludeStatus: SupportTicketStatus.CLOSED,
      nextStatus: SupportTicketStatus.CLOSED,
      stage: SupportTicketStage.USER_CANCELLATION,
      authorRole: SupportTicketAuthorRole.USER,
      authorUserId: user.sub,
      decision: SupportTicketDecision.CANCELLED,
      decisionReason: SupportTicketDecisionReason.CANCELLED_BY_USER,
      closedAt: new Date(),
      content: dto.content,
    });

    if (!updated) {
      throw new ConflictException(
        'Não foi possível encerrar o ticket porque o estado foi alterado. Recarregue a página para ver a atualização.'
      );
    }

    return this.toDetailDto(updated);
  }

  async listAdminTickets(
    query: ListAdminTicketsQueryDto
  ): Promise<PaginatedTicketsResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const { items, total } = await this.supportTicketsRepository.findManyForAdmin({
      queue: query.queue ?? 'PENDING_ADMIN',
      type: query.type,
      decision: query.decision,
      organizationId: query.organizationId,
      search: query.search,
      skip,
      take: limit,
    });

    return {
      items: items.map(item => this.toSummaryDto(item)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getAdminSummary() {
    return this.supportTicketsRepository.getAdminSummary();
  }

  async getAdminTicketById(ticketId: string): Promise<TicketDetailResponseDto> {
    const ticket = await this.supportTicketsRepository.findById(ticketId);

    if (!ticket) {
      throw new NotFoundException('Ticket não encontrado.');
    }

    return this.toDetailDto(ticket);
  }

  async adminRespond(
    admin: JwtPayload,
    ticketId: string,
    dto: AdminRespondTicketDto
  ): Promise<TicketDetailResponseDto> {
    const existing = await this.supportTicketsRepository.findById(ticketId);

    if (!existing) {
      throw new NotFoundException('Ticket não encontrado.');
    }

    if (existing.status === SupportTicketStatus.CLOSED) {
      throw new ConflictException('Este ticket já está encerrado e não aceita novas mensagens.');
    }

    if (existing.status !== SupportTicketStatus.OPEN) {
      throw new ConflictException(
        'A primeira resposta só pode ser enviada para tickets com status Aberto.'
      );
    }

    if (dto.action === AdminFirstResponseAction.REQUEST_CLARIFICATION) {
      if (dto.decisionReason) {
        throw new BadRequestException(
          'Não informe motivo de decisão ao solicitar esclarecimento.'
        );
      }

      const updated = await this.supportTicketsRepository.transitionWithEntry({
        ticketId,
        expectedStatus: SupportTicketStatus.OPEN,
        nextStatus: SupportTicketStatus.WAITING_USER_REPLY,
        stage: SupportTicketStage.ADMIN_RESPONSE,
        authorRole: SupportTicketAuthorRole.ADMIN,
        authorUserId: admin.sub,
        respondedByAdminId: admin.sub,
        content: dto.content,
      });

      if (!updated) {
        throw new ConflictException(
          'Não foi possível registrar a resposta porque o estado do ticket foi alterado.'
        );
      }

      return this.toDetailDto(updated);
    }

    const decision =
      dto.action === AdminFirstResponseAction.ACCEPT
        ? SupportTicketDecision.ACCEPTED
        : SupportTicketDecision.REJECTED;

    if (!dto.decisionReason) {
      throw new BadRequestException(
        'Selecione um motivo compatível para acatar ou recusar o ticket.'
      );
    }

    if (!isDecisionReasonCompatible(decision, dto.decisionReason)) {
      throw new BadRequestException(
        'O motivo selecionado não é compatível com a decisão informada.'
      );
    }

    const updated = await this.supportTicketsRepository.transitionWithEntry({
      ticketId,
      expectedStatus: SupportTicketStatus.OPEN,
      nextStatus: SupportTicketStatus.CLOSED,
      stage: SupportTicketStage.ADMIN_RESPONSE,
      authorRole: SupportTicketAuthorRole.ADMIN,
      authorUserId: admin.sub,
      respondedByAdminId: admin.sub,
      decision,
      decisionReason: dto.decisionReason,
      closedAt: new Date(),
      content: dto.content,
    });

    if (!updated) {
      throw new ConflictException(
        'Não foi possível encerrar o ticket porque o estado foi alterado.'
      );
    }

    return this.toDetailDto(updated);
  }

  async adminFinalResponse(
    admin: JwtPayload,
    ticketId: string,
    dto: AdminFinalResponseTicketDto
  ): Promise<TicketDetailResponseDto> {
    const existing = await this.supportTicketsRepository.findById(ticketId);

    if (!existing) {
      throw new NotFoundException('Ticket não encontrado.');
    }

    if (existing.status === SupportTicketStatus.CLOSED) {
      throw new ConflictException('Este ticket já está encerrado e não aceita novas mensagens.');
    }

    if (existing.status !== SupportTicketStatus.WAITING_ADMIN_FINAL) {
      throw new ConflictException(
        'A tréplica final só pode ser enviada após o recebimento da réplica do usuário.'
      );
    }

    const decision =
      dto.action === AdminFinalDecisionAction.ACCEPT
        ? SupportTicketDecision.ACCEPTED
        : SupportTicketDecision.REJECTED;

    if (!isDecisionReasonCompatible(decision, dto.decisionReason)) {
      throw new BadRequestException(
        'O motivo selecionado não é compatível com a decisão informada.'
      );
    }

    const updated = await this.supportTicketsRepository.transitionWithEntry({
      ticketId,
      expectedStatus: SupportTicketStatus.WAITING_ADMIN_FINAL,
      nextStatus: SupportTicketStatus.CLOSED,
      stage: SupportTicketStage.ADMIN_FINAL_RESPONSE,
      authorRole: SupportTicketAuthorRole.ADMIN,
      authorUserId: admin.sub,
      respondedByAdminId: admin.sub,
      decision,
      decisionReason: dto.decisionReason,
      closedAt: new Date(),
      content: dto.content,
    });

    if (!updated) {
      throw new ConflictException(
        'Não foi possível concluir a tréplica porque o estado do ticket foi alterado.'
      );
    }

    return this.toDetailDto(updated);
  }

  private toSummaryDto(
    record: SupportTicketSummaryRecord
  ): TicketSummaryResponseDto {
    return {
      id: record.id,
      protocolNumber: record.protocolNumber,
      protocolCode: formatProtocolCode(record.protocolNumber),
      type: record.type,
      status: record.status,
      subject: record.subject,
      relatedMenus: record.relatedMenus,
      decision: record.decision,
      decisionReason: record.decisionReason,
      createdByUser: record.createdByUser,
      organization: record.organization,
      respondedByAdmin: record.respondedByAdmin,
      closedAt: record.closedAt ? record.closedAt.toISOString() : null,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }

  private toDetailDto(
    record: SupportTicketDetailRecord
  ): TicketDetailResponseDto {
    return {
      ...this.toSummaryDto(record),
      entries: record.entries.map(entry => ({
        id: entry.id,
        stage: entry.stage,
        authorRole: entry.authorRole,
        author: entry.authorUser,
        content: entry.content,
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  }
}
