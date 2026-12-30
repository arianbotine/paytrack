import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appointmentsService } from '../services/appointmentsService';
import type {
  AppointmentStatus,
  AvailabilityRule,
  CreateAppointmentPayload,
  CreateAppointmentSeriesPayload,
  CreateSchedulingBlockPayload,
  ExtendAppointmentSeriesPayload,
  NextAvailableSlotsParams,
  PreviewAppointmentSeriesPayload,
  PreviewExtendAppointmentSeriesPayload,
  UpdateAppointmentParticipantStatusPayload,
  UpdateAppointmentPayload,
  UpdateAppointmentStatusPayload,
} from '../types';

export function useAppointments(params: {
  from?: string;
  to?: string;
  customerId?: string;
  status?: AppointmentStatus[];
}) {
  return useQuery({
    queryKey: ['appointments', 'list', params],
    queryFn: () => appointmentsService.list(params),
  });
}

export function useAvailabilityRules() {
  return useQuery({
    queryKey: ['appointments', 'availability-rules'],
    queryFn: () => appointmentsService.getAvailabilityRules(),
  });
}

export function useSchedulingBlocks(params?: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ['appointments', 'blocks', params],
    queryFn: () => appointmentsService.listBlocks(params),
  });
}

export function useAvailableSlots(
  params: { date: string; durationMinutes?: number },
  enabled = true
) {
  return useQuery({
    queryKey: ['appointments', 'available-slots', params],
    queryFn: () => appointmentsService.getAvailableSlots(params),
    enabled: enabled && Boolean(params.date),
  });
}

export function useNextAvailableSlots(
  params: NextAvailableSlotsParams,
  enabled = false
) {
  return useQuery({
    queryKey: ['appointments', 'next-available-slots', params],
    queryFn: () => appointmentsService.getNextAvailableSlots(params),
    enabled,
    staleTime: 0,
  });
}

export function useCreateAppointment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAppointmentPayload) =>
      appointmentsService.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });
}

export function useUpdateAppointment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateAppointmentPayload;
    }) => appointmentsService.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });
}

export function useUpdateAppointmentStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateAppointmentStatusPayload;
    }) => appointmentsService.updateStatus(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });
}

export function useUpdateAppointmentParticipantStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      appointmentId,
      participantId,
      payload,
    }: {
      appointmentId: string;
      participantId: string;
      payload: UpdateAppointmentParticipantStatusPayload;
    }) =>
      appointmentsService.updateParticipantStatus(
        appointmentId,
        participantId,
        payload
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });
}

export function useUpdateAvailabilityRules() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      rules: AvailabilityRule[];
      defaultDurationMinutes?: number;
      timeZone?: string;
    }) => appointmentsService.updateAvailabilityRules(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['organization'] });
    },
  });
}

export function useCreateSchedulingBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSchedulingBlockPayload) =>
      appointmentsService.createBlock(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });
}

export function useDeleteSchedulingBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => appointmentsService.deleteBlock(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });
}

export function usePreviewAppointmentSeries() {
  return useMutation({
    mutationFn: (payload: PreviewAppointmentSeriesPayload) =>
      appointmentsService.previewSeries(payload),
  });
}

export function useCreateAppointmentSeries() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAppointmentSeriesPayload) =>
      appointmentsService.createSeries(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['receivables'] });
    },
  });
}

export function usePreviewExtendAppointmentSeries() {
  return useMutation({
    mutationFn: ({
      seriesId,
      payload,
    }: {
      seriesId: string;
      payload: PreviewExtendAppointmentSeriesPayload;
    }) => appointmentsService.previewExtendSeries(seriesId, payload),
  });
}

export function useExtendAppointmentSeries() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      seriesId,
      payload,
    }: {
      seriesId: string;
      payload: ExtendAppointmentSeriesPayload;
    }) => appointmentsService.extendSeries(seriesId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });
}
