import { api } from '@/lib/api';
import type {
  Appointment,
  AppointmentStatus,
  AvailabilityRule,
  AvailabilityRulesResponse,
  AvailabilitySlotsResponse,
  CreateAppointmentPayload,
  CreateAppointmentSeriesPayload,
  CreateSchedulingBlockPayload,
  ExtendAppointmentSeriesPayload,
  NextAvailabilitySlotsResponse,
  NextAvailableSlotsParams,
  PreviewAppointmentSeriesPayload,
  PreviewExtendAppointmentSeriesPayload,
  SchedulingBlock,
  SeriesMutationResponse,
  SeriesPreviewResponse,
  UpdateAppointmentParticipantStatusPayload,
  UpdateAppointmentPayload,
  UpdateAppointmentStatusPayload,
} from '../types';

export const appointmentsService = {
  async list(params: {
    from?: string;
    to?: string;
    customerId?: string;
    status?: AppointmentStatus[];
  }): Promise<Appointment[]> {
    const response = await api.get<Appointment[]>('/appointments', {
      params: {
        ...params,
        status: params.status?.length ? params.status.join(',') : undefined,
      },
    });
    return response.data;
  },

  async findOne(id: string): Promise<Appointment> {
    const response = await api.get<Appointment>(`/appointments/${id}`);
    return response.data;
  },

  async create(payload: CreateAppointmentPayload): Promise<Appointment> {
    const response = await api.post<Appointment>('/appointments', payload);
    return response.data;
  },

  async update(
    id: string,
    payload: UpdateAppointmentPayload
  ): Promise<Appointment> {
    const response = await api.patch<Appointment>(
      `/appointments/${id}`,
      payload
    );
    return response.data;
  },

  async updateStatus(
    id: string,
    payload: UpdateAppointmentStatusPayload
  ): Promise<Appointment> {
    const response = await api.patch<Appointment>(
      `/appointments/${id}/status`,
      payload
    );
    return response.data;
  },

  async updateParticipantStatus(
    appointmentId: string,
    participantId: string,
    payload: UpdateAppointmentParticipantStatusPayload
  ): Promise<Appointment> {
    const response = await api.patch<Appointment>(
      `/appointments/${appointmentId}/participants/${participantId}/status`,
      payload
    );
    return response.data;
  },

  async getAvailabilityRules(): Promise<AvailabilityRulesResponse> {
    const response = await api.get<AvailabilityRulesResponse>(
      '/appointments/availability-rules'
    );
    return response.data;
  },

  async updateAvailabilityRules(payload: {
    rules: AvailabilityRule[];
    defaultDurationMinutes?: number;
    timeZone?: string;
  }): Promise<AvailabilityRulesResponse> {
    const response = await api.put<AvailabilityRulesResponse>(
      '/appointments/availability-rules',
      payload
    );
    return response.data;
  },

  async listBlocks(params?: {
    from?: string;
    to?: string;
  }): Promise<SchedulingBlock[]> {
    const response = await api.get<SchedulingBlock[]>('/appointments/blocks', {
      params,
    });
    return response.data;
  },

  async createBlock(
    payload: CreateSchedulingBlockPayload
  ): Promise<SchedulingBlock> {
    const response = await api.post<SchedulingBlock>(
      '/appointments/blocks',
      payload
    );
    return response.data;
  },

  async deleteBlock(id: string): Promise<void> {
    await api.delete(`/appointments/blocks/${id}`);
  },

  async getAvailableSlots(params: {
    date: string;
    durationMinutes?: number;
  }): Promise<AvailabilitySlotsResponse> {
    const response = await api.get<AvailabilitySlotsResponse>(
      '/appointments/availability',
      { params }
    );
    return response.data;
  },

  async getNextAvailableSlots(
    params?: NextAvailableSlotsParams
  ): Promise<NextAvailabilitySlotsResponse> {
    const response = await api.get<NextAvailabilitySlotsResponse>(
      '/appointments/availability/next',
      { params }
    );
    return response.data;
  },

  async previewSeries(
    payload: PreviewAppointmentSeriesPayload
  ): Promise<SeriesPreviewResponse> {
    const response = await api.post<SeriesPreviewResponse>(
      '/appointments/series/preview',
      payload
    );
    return response.data;
  },

  async createSeries(
    payload: CreateAppointmentSeriesPayload
  ): Promise<SeriesMutationResponse> {
    const response = await api.post<SeriesMutationResponse>(
      '/appointments/series',
      payload
    );
    return response.data;
  },

  async previewExtendSeries(
    seriesId: string,
    payload: PreviewExtendAppointmentSeriesPayload
  ): Promise<SeriesPreviewResponse> {
    const response = await api.post<SeriesPreviewResponse>(
      `/appointments/series/${seriesId}/extend/preview`,
      payload
    );
    return response.data;
  },

  async extendSeries(
    seriesId: string,
    payload: ExtendAppointmentSeriesPayload
  ): Promise<SeriesMutationResponse> {
    const response = await api.post<SeriesMutationResponse>(
      `/appointments/series/${seriesId}/extend`,
      payload
    );
    return response.data;
  },
};
