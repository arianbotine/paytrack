import React from 'react';
import {
  Box,
  Button,
  IconButton,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import PaymentIcon from '@mui/icons-material/Payment';
import { formatCurrency } from '../utils/currencyUtils';
import {
  centsToAmount,
  sumBatchAmountCents,
  type BatchSelectableItem,
} from '../utils/batchSelection';

interface BatchSelectionBarProps {
  mode: 'payable' | 'receivable';
  selectedItems: readonly BatchSelectableItem[];
  hidden?: boolean;
  canRegisterPayment?: boolean;
  onClear: () => void;
  onConfirm?: () => void;
  onAddCalendarReminders?: () => void;
}

/**
 * Barra flutuante inferior exibindo contagem e soma em tempo real das parcelas
 * ou contas selecionadas para baixa em lote e/ou adição ao Google Calendar.
 */
export const BatchSelectionBar: React.FC<BatchSelectionBarProps> = ({
  mode,
  selectedItems,
  hidden = false,
  canRegisterPayment = true,
  onClear,
  onConfirm,
  onAddCalendarReminders,
}) => {
  if (hidden || selectedItems.length === 0) return null;

  const uniqueAccountCount = new Set(
    selectedItems.map(item => item.accountId)
  ).size;
  const totalAmount = centsToAmount(sumBatchAmountCents(selectedItems));
  const showPaymentAction = canRegisterPayment && Boolean(onConfirm);
  const showCalendarAction = Boolean(onAddCalendarReminders);
  const countLabel = showPaymentAction
    ? selectedItems.length === 1
      ? '1 parcela selecionada'
      : `${selectedItems.length} parcelas selecionadas`
    : uniqueAccountCount === 1
      ? '1 conta selecionada'
      : `${uniqueAccountCount} contas selecionadas`;
  const actionLabel =
    mode === 'receivable'
      ? 'Registrar recebimento em lote'
      : 'Registrar pagamento em lote';

  return (
    <Box
      role="region"
      aria-label="Seleção em lote"
      sx={{
        position: 'fixed',
        bottom: {
          xs: 'calc(68px + env(safe-area-inset-bottom))',
          md: 24,
        },
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: theme => theme.zIndex.appBar + 1,
        width: { xs: 'calc(100% - 20px)', md: 'auto' },
        maxWidth: 820,
      }}
    >
      <Paper
        elevation={8}
        sx={{
          px: 2.5,
          py: 1.5,
          borderRadius: 2,
          border: 1,
          borderColor: 'primary.main',
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'stretch', sm: 'center' },
          gap: { xs: 1.25, sm: 2.5 },
        }}
      >
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box>
            <Typography variant="body2" fontWeight={600}>
              {countLabel}
            </Typography>
            {showPaymentAction && (
              <Typography
                variant="subtitle1"
                fontWeight={700}
                color="primary.main"
                sx={{ fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}
              >
                {formatCurrency(totalAmount)}
              </Typography>
            )}
          </Box>
        </Stack>

        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          justifyContent={{ xs: 'stretch', sm: 'flex-end' }}
          flexWrap="wrap"
          useFlexGap
        >
          {showPaymentAction && onConfirm && (
            <Button
              variant="contained"
              color={mode === 'receivable' ? 'success' : 'primary'}
              startIcon={<PaymentIcon />}
              onClick={onConfirm}
              sx={{
                minHeight: { xs: 44, md: 40 },
                fontWeight: 600,
                flex: { xs: 1, sm: 'none' },
              }}
            >
              {actionLabel}
            </Button>
          )}
          {showCalendarAction && onAddCalendarReminders && (
            <Button
              variant={showPaymentAction ? 'outlined' : 'contained'}
              color="primary"
              startIcon={<EventAvailableIcon />}
              onClick={onAddCalendarReminders}
              sx={{
                minHeight: { xs: 44, md: 40 },
                fontWeight: 600,
                flex: { xs: 1, sm: 'none' },
              }}
            >
              {showPaymentAction
                ? 'Google Calendar'
                : 'Adicionar ao Google Calendar'}
            </Button>
          )}
          <IconButton
            size="small"
            aria-label="Limpar seleção"
            onClick={onClear}
            sx={{ minWidth: { xs: 44, md: 36 }, minHeight: { xs: 44, md: 36 } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Paper>
    </Box>
  );
};
