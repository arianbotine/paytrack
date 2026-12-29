import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface OrganizationSettingsResponse {
  id: string;
  name: string;
  notificationLeadDays: number;
  notificationPollingSeconds: number;
  showOverdueNotifications: boolean;
  schedulingEnabled: boolean;
  schedulingDefaultDurationMinutes: number;
  schedulingTimeZone: string;
}

export const ORGANIZATION_SETTINGS_QUERY_KEY = [
  'organization',
  'settings',
] as const;

/**
 * Consulta as configurações da organização ativa (notificações e módulo de agendamentos).
 */
export function useOrganizationSettings(enabled = true) {
  return useQuery({
    queryKey: ORGANIZATION_SETTINGS_QUERY_KEY,
    queryFn: async (): Promise<OrganizationSettingsResponse> => {
      const response = await api.get('/organization');
      return response.data;
    },
    enabled,
    staleTime: 60_000,
  });
}
