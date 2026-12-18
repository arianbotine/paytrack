import { api } from '@/lib/api';
import type { InviteCodeItem, InviteCodeRole } from './inviteCodeUtils';

export interface CreateOrgInviteCodePayload {
  role: InviteCodeRole;
  expiresInMinutes: number;
}

export interface CreateAdminInviteCodePayload extends CreateOrgInviteCodePayload {
  organizationId: string;
}

export const inviteCodesApi = {
  listOrgCodes: async (): Promise<InviteCodeItem[]> => {
    const response = await api.get<InviteCodeItem[]>('/users/invite-codes');
    return response.data;
  },

  createOrgCode: async (
    payload: CreateOrgInviteCodePayload
  ): Promise<InviteCodeItem> => {
    const response = await api.post<InviteCodeItem>(
      '/users/invite-codes',
      payload
    );
    return response.data;
  },

  revokeOrgCode: async (id: string): Promise<InviteCodeItem> => {
    const response = await api.delete<InviteCodeItem>(
      `/users/invite-codes/${id}`
    );
    return response.data;
  },

  listAdminCodes: async (organizationId?: string): Promise<InviteCodeItem[]> => {
    const response = await api.get<InviteCodeItem[]>('/admin/invite-codes', {
      params: organizationId ? { organizationId } : undefined,
    });
    return response.data;
  },

  createAdminCode: async (
    payload: CreateAdminInviteCodePayload
  ): Promise<InviteCodeItem> => {
    const response = await api.post<InviteCodeItem>(
      '/admin/invite-codes',
      payload
    );
    return response.data;
  },

  revokeAdminCode: async (id: string): Promise<InviteCodeItem> => {
    const response = await api.delete<InviteCodeItem>(
      `/admin/invite-codes/${id}`
    );
    return response.data;
  },

  redeemCode: async (code: string) => {
    const response = await api.post('/auth/redeem-invite-code', { code });
    return response.data;
  },
};
