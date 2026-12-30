import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ticketsApi } from '../api/ticketsApi';
import type {
  AdminFinalResponsePayload,
  AdminRespondPayload,
  CloseTicketPayload,
  CreateTicketPayload,
  ListAdminTicketsParams,
  ListUserTicketsParams,
  ReplyTicketPayload,
} from '../types';

export const ticketKeys = {
  all: ['tickets'] as const,
  userLists: () => [...ticketKeys.all, 'user-list'] as const,
  userList: (params: ListUserTicketsParams) =>
    [...ticketKeys.userLists(), params] as const,
  userSummary: () => [...ticketKeys.all, 'user-summary'] as const,
  userDetail: (id: string) => [...ticketKeys.all, 'user-detail', id] as const,
  adminLists: () => [...ticketKeys.all, 'admin-list'] as const,
  adminList: (params: ListAdminTicketsParams) =>
    [...ticketKeys.adminLists(), params] as const,
  adminSummary: () => [...ticketKeys.all, 'admin-summary'] as const,
  adminDetail: (id: string) => [...ticketKeys.all, 'admin-detail', id] as const,
};

export function useMyTickets(params: ListUserTicketsParams) {
  return useQuery({
    queryKey: ticketKeys.userList(params),
    queryFn: () => ticketsApi.listMyTickets(params),
  });
}

export function useMyTicketsSummary(enabled = true) {
  return useQuery({
    queryKey: ticketKeys.userSummary(),
    queryFn: () => ticketsApi.getMySummary(),
    enabled,
    staleTime: 30_000,
  });
}

export function useMyTicketDetail(id: string) {
  return useQuery({
    queryKey: ticketKeys.userDetail(id),
    queryFn: () => ticketsApi.getMyTicketById(id),
    enabled: Boolean(id),
  });
}

export function useCreateTicket() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateTicketPayload) =>
      ticketsApi.createTicket(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
    },
  });
}

export function useReplyTicket(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ReplyTicketPayload) =>
      ticketsApi.replyToTicket(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
    },
  });
}

export function useCloseTicket(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CloseTicketPayload) =>
      ticketsApi.closeTicket(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
    },
  });
}

export function useAdminTickets(params: ListAdminTicketsParams) {
  return useQuery({
    queryKey: ticketKeys.adminList(params),
    queryFn: () => ticketsApi.listAdminTickets(params),
  });
}

export function useAdminTicketsSummary(enabled = true) {
  return useQuery({
    queryKey: ticketKeys.adminSummary(),
    queryFn: () => ticketsApi.getAdminSummary(),
    enabled,
    staleTime: 30_000,
  });
}

export function useAdminTicketDetail(id: string) {
  return useQuery({
    queryKey: ticketKeys.adminDetail(id),
    queryFn: () => ticketsApi.getAdminTicketById(id),
    enabled: Boolean(id),
  });
}

export function useAdminRespondTicket(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: AdminRespondPayload) =>
      ticketsApi.adminRespond(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
    },
  });
}

export function useAdminFinalResponseTicket(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: AdminFinalResponsePayload) =>
      ticketsApi.adminFinalResponse(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
    },
  });
}
