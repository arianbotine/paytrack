import { api } from '@/lib/api';
import type {
  AdminFinalResponsePayload,
  AdminRespondPayload,
  AdminTicketsSummary,
  CloseTicketPayload,
  CreateTicketPayload,
  ListAdminTicketsParams,
  ListUserTicketsParams,
  PaginatedTickets,
  ReplyTicketPayload,
  TicketDetail,
  UserTicketsSummary,
} from '../types';

export const ticketsApi = {
  async createTicket(payload: CreateTicketPayload): Promise<TicketDetail> {
    const response = await api.post<TicketDetail>('/tickets', payload);
    return response.data;
  },

  async listMyTickets(
    params: ListUserTicketsParams = {}
  ): Promise<PaginatedTickets> {
    const response = await api.get<PaginatedTickets>('/tickets', { params });
    return response.data;
  },

  async getMySummary(): Promise<UserTicketsSummary> {
    const response = await api.get<UserTicketsSummary>('/tickets/summary');
    return response.data;
  },

  async getMyTicketById(id: string): Promise<TicketDetail> {
    const response = await api.get<TicketDetail>(`/tickets/${id}`);
    return response.data;
  },

  async replyToTicket(
    id: string,
    payload: ReplyTicketPayload
  ): Promise<TicketDetail> {
    const response = await api.post<TicketDetail>(
      `/tickets/${id}/reply`,
      payload
    );
    return response.data;
  },

  async closeTicket(
    id: string,
    payload: CloseTicketPayload
  ): Promise<TicketDetail> {
    const response = await api.post<TicketDetail>(
      `/tickets/${id}/close`,
      payload
    );
    return response.data;
  },

  async listAdminTickets(
    params: ListAdminTicketsParams = {}
  ): Promise<PaginatedTickets> {
    const response = await api.get<PaginatedTickets>('/admin/tickets', {
      params,
    });
    return response.data;
  },

  async getAdminSummary(): Promise<AdminTicketsSummary> {
    const response = await api.get<AdminTicketsSummary>(
      '/admin/tickets/summary'
    );
    return response.data;
  },

  async getAdminTicketById(id: string): Promise<TicketDetail> {
    const response = await api.get<TicketDetail>(`/admin/tickets/${id}`);
    return response.data;
  },

  async adminRespond(
    id: string,
    payload: AdminRespondPayload
  ): Promise<TicketDetail> {
    const response = await api.post<TicketDetail>(
      `/admin/tickets/${id}/respond`,
      payload
    );
    return response.data;
  },

  async adminFinalResponse(
    id: string,
    payload: AdminFinalResponsePayload
  ): Promise<TicketDetail> {
    const response = await api.post<TicketDetail>(
      `/admin/tickets/${id}/final-response`,
      payload
    );
    return response.data;
  },
};
