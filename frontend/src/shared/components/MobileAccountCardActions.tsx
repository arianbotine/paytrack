import React from 'react';
import { Button, CardActions } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import HistoryIcon from '@mui/icons-material/History';
import PaymentIcon from '@mui/icons-material/Payment';
import { MobileOverflowActionsMenu } from './MobileOverflowActionsMenu';

export interface MobileAccountCardActionsProps {
  accountType: 'payable' | 'receivable';
  entityName: string;
  accountStatus: 'PENDING' | 'PARTIAL' | 'PAID';
  settledAmount: number;
  totalInstallments: number;
  nextOpenInstallmentNumber?: number | null;
  calendarLabel?: string;
  onPrimaryPayment?: () => void;
  onAddCalendarReminder?: () => void;
  onEdit?: () => void;
  onViewPayments?: () => void;
  onDelete?: () => void;
}

/**
 * Barra de ações mobile do card pai de uma conta a pagar ou a receber.
 *
 * Oferece atalho direto de pagamento/recebimento da próxima parcela em aberto com
 * alvo tátil mínimo de 44px e agrupa edição, histórico, Google Calendar e exclusão
 * em menu overflow.
 */
export const MobileAccountCardActions: React.FC<
  MobileAccountCardActionsProps
> = ({
  accountType,
  entityName,
  accountStatus,
  settledAmount,
  totalInstallments,
  nextOpenInstallmentNumber,
  calendarLabel,
  onPrimaryPayment,
  onAddCalendarReminder,
  onEdit,
  onViewPayments,
  onDelete,
}) => {
  const verb = accountType === 'receivable' ? 'Receber' : 'Pagar';
  const showPaymentAsPrimary =
    accountStatus !== 'PAID' && Boolean(onPrimaryPayment);
  const showHistoryAsPrimary =
    !showPaymentAsPrimary && Boolean(onViewPayments) && settledAmount > 0;
  const showEditAsPrimary =
    !showPaymentAsPrimary && !showHistoryAsPrimary && Boolean(onEdit);
  const showCalendarAsPrimary =
    !showPaymentAsPrimary &&
    !showHistoryAsPrimary &&
    !showEditAsPrimary &&
    Boolean(onAddCalendarReminder);

  const showEditInMenu = Boolean(onEdit) && !showEditAsPrimary;
  const showHistoryInMenu =
    Boolean(onViewPayments) && settledAmount > 0 && !showHistoryAsPrimary;
  const showCalendarInMenu =
    Boolean(onAddCalendarReminder) && !showCalendarAsPrimary;
  const showDeleteInMenu = Boolean(onDelete);
  const hasMenuItems =
    showEditInMenu || showHistoryInMenu || showCalendarInMenu || showDeleteInMenu;
  const hasPrimaryAction =
    showPaymentAsPrimary ||
    showHistoryAsPrimary ||
    showEditAsPrimary ||
    showCalendarAsPrimary;

  if (!hasPrimaryAction && !hasMenuItems) {
    return null;
  }

  const primaryPaymentLabel =
    totalInstallments > 1 && nextOpenInstallmentNumber
      ? `${verb} ${nextOpenInstallmentNumber}ª parcela`
      : verb;

  return (
    <CardActions sx={{ px: 2, pb: 1.5, pt: 0.5, gap: 1 }}>
      {showPaymentAsPrimary && onPrimaryPayment && (
        <Button
          fullWidth
          variant="contained"
          color="primary"
          startIcon={<PaymentIcon />}
          onClick={onPrimaryPayment}
          sx={{ minHeight: 44, fontWeight: 600 }}
        >
          {primaryPaymentLabel}
        </Button>
      )}

      {showHistoryAsPrimary && onViewPayments && (
        <Button
          fullWidth
          variant="outlined"
          color="inherit"
          startIcon={<HistoryIcon />}
          onClick={onViewPayments}
          sx={{ minHeight: 44, fontWeight: 500 }}
        >
          Ver histórico
        </Button>
      )}

      {showEditAsPrimary && onEdit && (
        <Button
          fullWidth
          variant="outlined"
          color="inherit"
          startIcon={<EditIcon />}
          onClick={onEdit}
          sx={{ minHeight: 44, fontWeight: 500 }}
        >
          Editar conta
        </Button>
      )}

      {showCalendarAsPrimary && onAddCalendarReminder && (
        <Button
          fullWidth
          variant="outlined"
          color="primary"
          startIcon={<EventAvailableIcon />}
          onClick={onAddCalendarReminder}
          sx={{ minHeight: 44, fontWeight: 500 }}
        >
          {calendarLabel || 'Adicionar ao Google Calendar'}
        </Button>
      )}

      {hasMenuItems && (
        <MobileOverflowActionsMenu
          ariaLabel={`Mais ações de ${entityName}`}
          editLabel="Editar conta"
          deleteLabel="Excluir conta"
          editIcon={<EditIcon fontSize="small" />}
          showEdit={showEditInMenu}
          showHistory={showHistoryInMenu}
          showDelete={showDeleteInMenu}
          calendarLabel={calendarLabel}
          onAddCalendarReminder={
            showCalendarInMenu ? onAddCalendarReminder : undefined
          }
          onEdit={onEdit}
          onViewPayments={onViewPayments}
          onDelete={onDelete}
        />
      )}
    </CardActions>
  );
};
