import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  IconButton,
  Skeleton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import AddIcon from '@mui/icons-material/Add';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import TuneIcon from '@mui/icons-material/Tune';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/lib/stores/authStore';
import { useUIStore } from '@/lib/stores/uiStore';
import { PageHeader } from '@/shared/components/PageHeader';
import {
  useReceivableCategories,
  useCustomers,
  useTags,
  useReceivableOperations,
} from '@/features/receivables/hooks/useReceivables';
import { ReceivableFormDialog } from '@/features/receivables/components/ReceivableFormDialog';
import type { ReceivableFormData } from '@/features/receivables/types';
import {
  useAppointments,
  useAvailabilityRules,
  useCreateAppointment,
  useCreateAppointmentSeries,
  useCreateSchedulingBlock,
  useDeleteSchedulingBlock,
  useSchedulingBlocks,
  useUpdateAppointment,
  useUpdateAppointmentParticipantStatus,
  useUpdateAppointmentStatus,
  useUpdateAvailabilityRules,
} from '../hooks/useAppointments';
import {
  AppointmentListView,
  DayTimelineView,
  MonthGridView,
  WeekGridView,
} from '../components/CalendarViews';
import { AppointmentFormDialog } from '../components/AppointmentFormDialog';
import { AppointmentDetailDrawer } from '../components/AppointmentDetailDrawer';
import { AvailabilityDialog } from '../components/AvailabilityDialog';
import { PeriodDatePicker } from '../components/PeriodDatePicker';
import { NextAvailableSlotsPopover } from '../components/NextAvailableSlotsPopover';
import { SeriesExtendDialog } from '../components/SeriesExtendDialog';
import {
  formatAppointmentCustomerLabel,
  type Appointment,
  type AppointmentMutationScope,
  type AppointmentParticipant,
  type AppointmentStatus,
  type CreateAppointmentPayload,
  type CreateAppointmentSeriesPayload,
  type UpdateAppointmentPayload,
} from '../types';

type DesktopViewMode = 'day' | 'week' | 'month' | 'list';
type MobileViewMode = 'day' | 'list';

export function AppointmentsPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showNotification } = useUIStore();
  const role = useAuthStore(state => state.user?.currentOrganization?.role);

  const canManageAppointments = role === 'OWNER' || role === 'ADMIN';
  const canCreateReceivable =
    role === 'OWNER' || role === 'ADMIN' || role === 'ACCOUNTANT';

  const [currentDate, setCurrentDate] = useState<Date>(() => {
    const paramDate = searchParams.get('date');
    if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) {
      return new Date(`${paramDate}T12:00:00`);
    }
    return new Date();
  });
  const [desktopView, setDesktopView] = useState<DesktopViewMode>('week');
  const [mobileView, setMobileView] = useState<MobileViewMode>('day');

  const activeView = isMobile ? mobileView : desktopView;

  const [selectedAppointmentId, setSelectedAppointmentId] = useState<
    string | null
  >(() => searchParams.get('appointmentId'));
  const [formOpen, setFormOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] =
    useState<Appointment | null>(null);
  const [rescheduleSource, setRescheduleSource] =
    useState<Appointment | null>(null);
  const [slotPrefill, setSlotPrefill] = useState<{
    date?: string;
    startTime?: string;
    durationMinutes?: number;
  }>({});
  const [outsideWarning, setOutsideWarning] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [nextSlotsAnchorEl, setNextSlotsAnchorEl] =
    useState<HTMLElement | null>(null);
  const [receivableTarget, setReceivableTarget] = useState<{
    appointment: Appointment;
    participant?: AppointmentParticipant;
  } | null>(null);
  const [receivableSeriesTarget, setReceivableSeriesTarget] = useState<{
    appointment: Appointment;
    mode: 'SINGLE_PACKAGE' | 'PERIODIC_RECURRENCE';
  } | null>(null);
  const [extendingAppointment, setExtendingAppointment] =
    useState<Appointment | null>(null);

  const range = useMemo(() => {
    if (activeView === 'month') {
      const from = startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 });
      const to = endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 });
      return { from: from.toISOString(), to: to.toISOString() };
    }
    if (activeView === 'list') {
      const from = startOfWeek(currentDate, { weekStartsOn: 1 });
      const to = addDays(from, 30);
      return { from: from.toISOString(), to: to.toISOString() };
    }
    const from = startOfWeek(currentDate, { weekStartsOn: 1 });
    const to = endOfWeek(currentDate, { weekStartsOn: 1 });
    return { from: from.toISOString(), to: to.toISOString() };
  }, [activeView, currentDate]);

  const { data: appointments = [], isLoading: loadingAppointments } =
    useAppointments(range);
  const { data: rulesData, isLoading: loadingRules } = useAvailabilityRules();
  const { data: blocks = [] } = useSchedulingBlocks(range);
  const { data: customers = [] } = useCustomers();
  const { data: categories = [] } = useReceivableCategories();
  const { data: tags = [] } = useTags();

  const createAppointment = useCreateAppointment();
  const createAppointmentSeries = useCreateAppointmentSeries();
  const updateAppointment = useUpdateAppointment();
  const updateStatus = useUpdateAppointmentStatus();
  const updateParticipantStatus = useUpdateAppointmentParticipantStatus();
  const updateRules = useUpdateAvailabilityRules();
  const createBlock = useCreateSchedulingBlock();
  const deleteBlock = useDeleteSchedulingBlock();
  const receivableOperations = useReceivableOperations({
    onCreateSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      setReceivableTarget(null);
      setReceivableSeriesTarget(null);
    },
  });

  const selectedAppointment = useMemo(
    () => appointments.find(a => a.id === selectedAppointmentId) ?? null,
    [appointments, selectedAppointmentId]
  );

  useEffect(() => {
    const paramApptId = searchParams.get('appointmentId');
    if (paramApptId) {
      setSelectedAppointmentId(paramApptId);
    }
  }, [searchParams]);

  const handleNavigatePeriod = (direction: 'prev' | 'next' | 'today') => {
    if (direction === 'today') {
      setCurrentDate(new Date());
      return;
    }
    const step = direction === 'next' ? 1 : -1;
    if (activeView === 'month') {
      setCurrentDate(prev =>
        step > 0 ? addMonths(prev, 1) : subMonths(prev, 1)
      );
    } else if (activeView === 'week') {
      setCurrentDate(prev =>
        step > 0 ? addWeeks(prev, 1) : subWeeks(prev, 1)
      );
    } else {
      setCurrentDate(prev => (step > 0 ? addDays(prev, 1) : subDays(prev, 1)));
    }
  };

  const periodLabel = useMemo(() => {
    if (activeView === 'month') {
      return format(currentDate, "MMMM 'de' yyyy", { locale: ptBR });
    }
    if (activeView === 'week') {
      const start = startOfWeek(currentDate, { weekStartsOn: 1 });
      const end = endOfWeek(currentDate, { weekStartsOn: 1 });
      return `${format(start, 'dd MMM', { locale: ptBR })} – ${format(
        end,
        'dd MMM yyyy',
        { locale: ptBR }
      )}`;
    }
    return format(currentDate, "EEEE, dd 'de' MMM yyyy", { locale: ptBR });
  }, [activeView, currentDate]);

  const handleOpenCreate = (
    date?: string,
    startTime?: string,
    durationMinutes?: number
  ) => {
    setEditingAppointment(null);
    setRescheduleSource(null);
    setSlotPrefill({ date, startTime, durationMinutes });
    setOutsideWarning(null);
    setFormError(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (appointment: Appointment) => {
    setEditingAppointment(appointment);
    setRescheduleSource(null);
    setSlotPrefill({});
    setOutsideWarning(null);
    setFormError(null);
    setFormOpen(true);
  };

  const handleOpenRescheduleAsNew = (appointment: Appointment) => {
    setEditingAppointment(null);
    setRescheduleSource(appointment);
    setSlotPrefill({ date: format(new Date(), 'yyyy-MM-dd') });
    setOutsideWarning(null);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmitAppointment = async (
    payload: CreateAppointmentPayload | UpdateAppointmentPayload,
    isEditing: boolean
  ) => {
    setOutsideWarning(null);
    setFormError(null);

    try {
      if (isEditing && editingAppointment) {
        const updated = await updateAppointment.mutateAsync({
          id: editingAppointment.id,
          payload,
        });
        setSelectedAppointmentId(updated.id);
        showNotification(
          (updated.affectedCount ?? 1) > 1
            ? `${updated.affectedCount} sessões da série atualizadas com sucesso!`
            : 'Agendamento atualizado com sucesso!',
          'success'
        );
      } else {
        const created = await createAppointment.mutateAsync(
          payload as CreateAppointmentPayload
        );
        setSelectedAppointmentId(created.id);
        showNotification('Agendamento criado com sucesso!', 'success');
      }
      setRescheduleSource(null);
      setFormOpen(false);
    } catch (error: any) {
      const status = error?.response?.status;
      const data = error?.response?.data;
      if (status === 422 && data?.code === 'OUTSIDE_AVAILABILITY') {
        setOutsideWarning(
          data.message ||
            'O horário selecionado está fora da disponibilidade. Confirme como encaixe.'
        );
        return;
      }
      setFormError(
        data?.message || 'Não foi possível salvar o agendamento. Tente novamente.'
      );
    }
  };

  const handleSubmitSeries = async (
    payload: CreateAppointmentSeriesPayload
  ) => {
    setFormError(null);
    try {
      const result = await createAppointmentSeries.mutateAsync(payload);
      if (result.appointments[0]) {
        setSelectedAppointmentId(result.appointments[0].id);
      }
      showNotification(
        `Série criada com ${result.createdCount} sessão(ões)!`,
        'success'
      );
      setFormOpen(false);
    } catch (error: any) {
      setFormError(
        error?.response?.data?.message ||
          'Não foi possível criar a série recorrente. Tente novamente.'
      );
    }
  };

  const handleChangeStatus = async (
    appointment: Appointment,
    status: AppointmentStatus,
    cancelReason?: string,
    scope?: AppointmentMutationScope
  ) => {
    try {
      const updated = await updateStatus.mutateAsync({
        id: appointment.id,
        payload: { status, cancelReason, scope },
      });
      showNotification(
        (updated.affectedCount ?? 1) > 1
          ? `${updated.affectedCount} sessões da série canceladas com sucesso!`
          : 'Status do agendamento atualizado!',
        'success'
      );
    } catch (error: any) {
      showNotification(
        error?.response?.data?.message || 'Erro ao atualizar status',
        'error'
      );
    }
  };

  const handleChangeParticipantStatus = async (
    appointment: Appointment,
    participant: AppointmentParticipant,
    status: AppointmentStatus
  ) => {
    try {
      await updateParticipantStatus.mutateAsync({
        appointmentId: appointment.id,
        participantId: participant.id,
        payload: { status },
      });
      showNotification(
        `Presença de ${participant.customer.name} atualizada!`,
        'success'
      );
    } catch (error: any) {
      showNotification(
        error?.response?.data?.message ||
          'Erro ao atualizar presença do participante',
        'error'
      );
    }
  };

  const handleCreateReceivableSubmit = (data: ReceivableFormData) => {
    receivableOperations.submitReceivable(data);
  };

  const handleCloseDrawer = () => {
    setSelectedAppointmentId(null);
    if (searchParams.has('appointmentId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('appointmentId');
      setSearchParams(next, { replace: true });
    }
  };

  const hasNoRulesConfigured =
    !loadingRules && (rulesData?.rules.length ?? 0) === 0;

  return (
    <Box sx={{ overflowX: 'hidden' }}>
      <PageHeader
        title="Agenda"
        subtitle="Atendimentos de clientes e rastreabilidade com Contas a Receber"
        secondaryAction={{
          label: isMobile ? 'Horários' : 'Disponibilidade',
          icon: <TuneIcon />,
          onClick: () => setAvailabilityOpen(true),
        }}
        action={
          canManageAppointments
            ? {
                label: isMobile ? 'Novo' : 'Novo agendamento',
                icon: <AddIcon />,
                onClick: () =>
                  handleOpenCreate(format(currentDate, 'yyyy-MM-dd')),
              }
            : undefined
        }
      />

      {hasNoRulesConfigured && (
        <Alert
          severity="info"
          sx={{ mb: 2 }}
          action={
            canManageAppointments ? (
              <Button
                color="inherit"
                size="small"
                onClick={() => setAvailabilityOpen(true)}
              >
                Configurar expediente
              </Button>
            ) : undefined
          }
        >
          Nenhum horário de atendimento configurado ainda. Defina a grade
          semanal da organização para identificar horários livres
          automaticamente.
        </Alert>
      )}

      <Stack
        direction={{ xs: 'column', md: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'stretch', md: 'center' }}
        spacing={1.5}
        sx={{ mb: 2 }}
      >
        <Stack
          direction="row"
          spacing={0.75}
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
          sx={{ minWidth: 0 }}
        >
          <IconButton
            size="small"
            aria-label="Período anterior"
            onClick={() => handleNavigatePeriod('prev')}
          >
            <ChevronLeftIcon />
          </IconButton>
          <Button
            size="small"
            variant="outlined"
            onClick={() => handleNavigatePeriod('today')}
          >
            Hoje
          </Button>
          <IconButton
            size="small"
            aria-label="Próximo período"
            onClick={() => handleNavigatePeriod('next')}
          >
            <ChevronRightIcon />
          </IconButton>
          <PeriodDatePicker
            currentDate={currentDate}
            periodLabel={periodLabel}
            highlightWeek={activeView === 'week'}
            onSelectDate={d => setCurrentDate(d)}
          />
        </Stack>

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1}
          alignItems={{ xs: 'stretch', sm: 'center' }}
        >
          {canManageAppointments && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<EventAvailableIcon fontSize="small" />}
              onClick={e => setNextSlotsAnchorEl(e.currentTarget)}
              aria-haspopup="dialog"
              aria-expanded={Boolean(nextSlotsAnchorEl)}
              sx={{ whiteSpace: 'nowrap' }}
            >
              Próximo horário
            </Button>
          )}

          {isMobile ? (
            <ToggleButtonGroup
              value={mobileView}
              exclusive
              size="small"
              fullWidth
              onChange={(_, val) => val && setMobileView(val)}
            >
              <ToggleButton value="day">Dia</ToggleButton>
              <ToggleButton value="list">Lista</ToggleButton>
            </ToggleButtonGroup>
          ) : (
            <ToggleButtonGroup
              value={desktopView}
              exclusive
              size="small"
              onChange={(_, val) => val && setDesktopView(val)}
            >
              <ToggleButton value="day">Dia</ToggleButton>
              <ToggleButton value="week">Semana</ToggleButton>
              <ToggleButton value="month">Mês</ToggleButton>
              <ToggleButton value="list">Lista</ToggleButton>
            </ToggleButtonGroup>
          )}
        </Stack>
      </Stack>

      {canManageAppointments && (
        <NextAvailableSlotsPopover
          open={Boolean(nextSlotsAnchorEl)}
          anchorEl={nextSlotsAnchorEl}
          hasRulesConfigured={(rulesData?.rules.length ?? 0) > 0}
          defaultDurationMinutes={rulesData?.defaultDurationMinutes ?? 60}
          onSelectSlot={(date, startTime, durationMinutes) =>
            handleOpenCreate(date, startTime, durationMinutes)
          }
          onOpenAvailability={() => setAvailabilityOpen(true)}
          onClose={() => setNextSlotsAnchorEl(null)}
        />
      )}

      {loadingAppointments ? (
        <Stack spacing={1.5}>
          <Skeleton variant="rounded" height={64} />
          <Skeleton variant="rounded" height={320} />
        </Stack>
      ) : activeView === 'week' ? (
        <WeekGridView
          currentDate={currentDate}
          appointments={appointments}
          rules={rulesData?.rules ?? []}
          blocks={blocks}
          timeZone={rulesData?.timeZone ?? 'America/Sao_Paulo'}
          selectedAppointmentId={selectedAppointmentId}
          canManageAppointments={canManageAppointments}
          canCreateReceivable={canCreateReceivable}
          onSelectAppointment={a => setSelectedAppointmentId(a.id)}
          onSelectSlot={handleOpenCreate}
          onSelectDate={d => setCurrentDate(d)}
          onQuickCreateReceivable={a =>
            setReceivableTarget({ appointment: a })
          }
        />
      ) : activeView === 'month' ? (
        <MonthGridView
          currentDate={currentDate}
          appointments={appointments}
          rules={rulesData?.rules ?? []}
          blocks={blocks}
          selectedAppointmentId={selectedAppointmentId}
          canManageAppointments={canManageAppointments}
          canCreateReceivable={canCreateReceivable}
          onSelectAppointment={a => setSelectedAppointmentId(a.id)}
          onSelectSlot={handleOpenCreate}
          onSelectDate={d => {
            setCurrentDate(d);
            setDesktopView('day');
          }}
          onQuickCreateReceivable={a =>
            setReceivableTarget({ appointment: a })
          }
        />
      ) : activeView === 'list' ? (
        <AppointmentListView
          appointments={appointments}
          timeZone={rulesData?.timeZone ?? 'America/Sao_Paulo'}
          selectedAppointmentId={selectedAppointmentId}
          onSelectAppointment={a => setSelectedAppointmentId(a.id)}
        />
      ) : (
        <DayTimelineView
          currentDate={currentDate}
          appointments={appointments}
          rules={rulesData?.rules ?? []}
          blocks={blocks}
          timeZone={rulesData?.timeZone ?? 'America/Sao_Paulo'}
          selectedAppointmentId={selectedAppointmentId}
          canManageAppointments={canManageAppointments}
          canCreateReceivable={canCreateReceivable}
          onSelectAppointment={a => setSelectedAppointmentId(a.id)}
          onSelectSlot={handleOpenCreate}
          onSelectDate={d => setCurrentDate(d)}
          onQuickCreateReceivable={a =>
            setReceivableTarget({ appointment: a })
          }
          showMobileDayStrip={isMobile}
        />
      )}

      <AppointmentDetailDrawer
        appointment={selectedAppointment}
        open={Boolean(selectedAppointment)}
        canManageAppointments={canManageAppointments}
        canCreateReceivable={canCreateReceivable}
        isUpdatingStatus={
          updateStatus.isPending || updateParticipantStatus.isPending
        }
        onClose={handleCloseDrawer}
        onEdit={handleOpenEdit}
        onRescheduleAsNew={handleOpenRescheduleAsNew}
        onExtendSeries={appt => setExtendingAppointment(appt)}
        onChangeStatus={handleChangeStatus}
        onChangeParticipantStatus={handleChangeParticipantStatus}
        onCreateReceivable={(appt, participant) =>
          setReceivableTarget({ appointment: appt, participant })
        }
        onCreateSeriesReceivable={(appt, mode) =>
          setReceivableSeriesTarget({ appointment: appt, mode })
        }
        onOpenReceivable={receivableId =>
          navigate(`/receivables?accountId=${receivableId}`)
        }
        onOpenReceivablesList={() => navigate('/receivables')}
      />

      <AppointmentFormDialog
        open={formOpen}
        appointment={editingAppointment}
        rescheduleSource={rescheduleSource}
        initialDate={slotPrefill.date}
        initialStartTime={slotPrefill.startTime}
        initialDurationMinutes={slotPrefill.durationMinutes}
        defaultDurationMinutes={rulesData?.defaultDurationMinutes ?? 60}
        customers={customers}
        isSubmitting={
          createAppointment.isPending ||
          createAppointmentSeries.isPending ||
          updateAppointment.isPending
        }
        outsideAvailabilityWarning={outsideWarning}
        errorMessage={formError}
        onClearWarnings={() => {
          setOutsideWarning(null);
          setFormError(null);
        }}
        onSubmit={handleSubmitAppointment}
        onSubmitSeries={handleSubmitSeries}
        onClose={() => {
          setRescheduleSource(null);
          setFormOpen(false);
        }}
      />

      <SeriesExtendDialog
        open={Boolean(extendingAppointment?.series)}
        series={extendingAppointment?.series ?? null}
        customerName={
          extendingAppointment
            ? formatAppointmentCustomerLabel(extendingAppointment)
            : undefined
        }
        onSuccess={createdCount => {
          showNotification(
            `${createdCount} nova(s) sessão(ões) adicionada(s) à série!`,
            'success'
          );
        }}
        onClose={() => setExtendingAppointment(null)}
      />

      <AvailabilityDialog
        open={availabilityOpen}
        initialRules={rulesData?.rules ?? []}
        defaultDurationMinutes={rulesData?.defaultDurationMinutes ?? 60}
        timeZone={rulesData?.timeZone ?? 'America/Sao_Paulo'}
        blocks={blocks}
        canManage={canManageAppointments}
        isSavingRules={updateRules.isPending}
        isSavingBlock={createBlock.isPending}
        onSaveRules={async payload => {
          try {
            await updateRules.mutateAsync(payload);
            showNotification('Horários de atendimento atualizados!', 'success');
            setAvailabilityOpen(false);
          } catch (error: any) {
            showNotification(
              error?.response?.data?.message ||
                'Erro ao salvar horários de atendimento',
              'error'
            );
          }
        }}
        onCreateBlock={async payload => {
          try {
            await createBlock.mutateAsync(payload);
            showNotification('Bloqueio cadastrado com sucesso!', 'success');
          } catch (error: any) {
            showNotification(
              error?.response?.data?.message || 'Erro ao criar bloqueio',
              'error'
            );
          }
        }}
        onDeleteBlock={async id => {
          try {
            await deleteBlock.mutateAsync(id);
            showNotification('Bloqueio removido!', 'success');
          } catch (error: any) {
            showNotification(
              error?.response?.data?.message || 'Erro ao remover bloqueio',
              'error'
            );
          }
        }}
        onClose={() => setAvailabilityOpen(false)}
      />

      <ReceivableFormDialog
        open={Boolean(receivableTarget || receivableSeriesTarget)}
        receivable={null}
        initialAppointment={
          receivableTarget
            ? {
                id: receivableTarget.appointment.id,
                participantId: receivableTarget.participant?.id,
                customerId:
                  receivableTarget.participant?.customerId ??
                  receivableTarget.appointment.customerId,
                startsAt: receivableTarget.appointment.startsAt,
                endsAt: receivableTarget.appointment.endsAt,
                notes: receivableTarget.appointment.notes,
              }
            : null
        }
        initialAppointmentSeries={
          receivableSeriesTarget?.appointment.series
            ? {
                id: receivableSeriesTarget.appointment.series.id,
                customerId: receivableSeriesTarget.appointment.customerId,
                plannedOccurrences:
                  receivableSeriesTarget.appointment.series.plannedOccurrences,
                startDate: receivableSeriesTarget.appointment.series.startDate,
                startTime: receivableSeriesTarget.appointment.series.startTime,
                notes: receivableSeriesTarget.appointment.notes,
                preferRecurring:
                  receivableSeriesTarget.mode === 'PERIODIC_RECURRENCE',
              }
            : null
        }
        canCreateCounterparty={false}
        customers={customers}
        categories={categories}
        tags={tags}
        isSubmitting={receivableOperations.isSubmitting}
        onSubmit={handleCreateReceivableSubmit}
        onClose={() => {
          setReceivableTarget(null);
          setReceivableSeriesTarget(null);
        }}
      />
    </Box>
  );
}
