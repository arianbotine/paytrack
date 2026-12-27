import { api } from '@/lib/api';
import type {
  InspectInviteCodeResponse,
  InviteCodeItem,
  InviteCodePurpose,
  InviteCodeRole,
  OrganizationCapacitySummary,
} from './inviteCodeUtils';

export interface CreateOrgInviteCodePayload {
  role: InviteCodeRole;
  expiresInMinutes: number;
}

export interface CreateAdminInviteCodePayload {
  purpose?: InviteCodePurpose;
  organizationId?: string;
  role?: InviteCodeRole;
  initialMaxUsers?: number | null;
  expiresInMinutes: number;
}

export interface RedeemInviteCodePayload {
  code: string;
  organizationName?: string;
  document?: string;
}

export const inviteCodesApi = {
  listOrgCodes: async (): Promise<InviteCodeItem[]> => {
    const response = await api.get<InviteCodeItem[]>('/users/invite-codes');
    return response.data;
  },

  getOrgCapacity: async (): Promise<OrganizationCapacitySummary> => {
    const response = await api.get<OrganizationCapacitySummary>(
      '/users/invite-codes/capacity'
    );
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

  listAdminCodes: async (filters?: {
    organizationId?: string;
    purpose?: InviteCodePurpose;
  }): Promise<InviteCodeItem[]> => {
    const params: Record<string, string> = {};
    if (filters?.organizationId) {
      params.organizationId = filters.organizationId;
    }
    if (filters?.purpose) {
      params.purpose = filters.purpose;
    }
    const response = await api.get<InviteCodeItem[]>('/admin/invite-codes', {
      params: Object.keys(params).length > 0 ? params : undefined,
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

  inspectCode: async (code: string): Promise<InspectInviteCodeResponse> => {
    const response = await api.post<InspectInviteCodeResponse>(
      '/auth/inspect-invite-code',
      { code }
    );
    return response.data;
  },

  redeemCode: async (payload: string | RedeemInviteCodePayload) => {
    const body = typeof payload === 'string' ? { code: payload } : payload;
    const response = await api.post('/auth/redeem-invite-code', body);
    return response.data;
  },
};
