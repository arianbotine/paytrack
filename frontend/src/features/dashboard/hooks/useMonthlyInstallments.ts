import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/stores/authStore';
import type {
  MonthlyInstallmentsResponse,
  MonthlyInstallmentType,
} from '../types/monthlyInstallments';

export function useMonthlyInstallments(
  type: MonthlyInstallmentType | null,
  open: boolean
) {
  const organizationId = useAuthStore(
    state => state.user?.currentOrganization?.id
  );

  return useQuery<MonthlyInstallmentsResponse>({
    queryKey: ['dashboard', 'monthly-installments', organizationId, type],
    queryFn: async () => {
      const response = await api.get<MonthlyInstallmentsResponse>(
        '/dashboard/monthly-installments',
        {
          params: { type },
        }
      );
      return response.data;
    },
    enabled: open && Boolean(type) && Boolean(organizationId),
    staleTime: 0,
    gcTime: 5 * 60 * 1000,
    refetchOnMount: 'always',
    retry: false,
  });
}
