import { useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Chip,
  Stack,
  LinearProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Button,
  Alert,
  Paper,
  Grid,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PaymentIcon from '@mui/icons-material/Payment';
import AddIcon from '@mui/icons-material/Add';
import CalendarIcon from '@mui/icons-material/CalendarToday';
import NotesIcon from '@mui/icons-material/Notes';
import ReceiptIcon from '@mui/icons-material/Receipt';
import ReferenceIcon from '@mui/icons-material/ReceiptLong';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import PersonIcon from '@mui/icons-material/Person';
import { formatCurrency } from '../utils/currencyUtils';
import {
  formatRelativeDatetime,
  formatLocalDatetime,
} from '../utils/dateUtils';
import type { PaymentHistoryItem } from '../../features/payments/types';

interface PaymentHistoryTimelineProps {
  accountType: 'payable' | 'receivable';
  totalAmount: number;
  paidAmount: number;
  payments: PaymentHistoryItem[];
  isLoading?: boolean;
  onAddPayment?: () => void;
  entityName?: string;
  collapsible?: boolean;
}

const paymentMethodLabels: Record<string, string> = {
  CASH: 'Dinheiro',
  DEBIT_CARD: 'Cartão de Débito',
  CREDIT_CARD: 'Cartão de Crédito',
  BANK_TRANSFER: 'Transferência',
  PIX: 'PIX',
  BOLETO: 'Boleto',
  BANK_SLIP: 'Boleto',
  CHECK: 'Cheque',
  ACCOUNT_DEBIT: 'Débito em Conta',
  ACCOUNT_CREDIT: 'Crédito em Conta',
  OTHER: 'Outro',
};

const paymentMethodColors: Record<
  string,
  'success' | 'primary' | 'secondary' | 'warning' | 'info' | 'default'
> = {
  PIX: 'success',
  BANK_TRANSFER: 'primary',
  CASH: 'warning',
  DEBIT_CARD: 'info',
  CREDIT_CARD: 'secondary',
  BOLETO: 'default',
  BANK_SLIP: 'default',
  CHECK: 'default',
  ACCOUNT_DEBIT: 'primary',
  ACCOUNT_CREDIT: 'success',
  OTHER: 'default',
};

const getChipColor = (
  isPaid: boolean,
  paidAmount: number
): 'success' | 'warning' | 'default' => {
  if (isPaid) return 'success';
  if (paidAmount > 0) return 'warning';
  return 'default';
};

const getProgressBarColor = (isPaid: boolean, paidAmount: number): string => {
  if (isPaid) return 'success.main';
  if (paidAmount > 0) return 'warning.main';
  return 'primary.main';
};

export const PaymentHistoryTimeline = ({
  accountType,
  totalAmount,
  paidAmount,
  payments,
  isLoading = false,
  onAddPayment,
  entityName,
  collapsible = true,
}: PaymentHistoryTimelineProps) => {
  const [expanded, setExpanded] = useState(true);

  const pendingAmount = Math.max(0, totalAmount - paidAmount);
  const progressPercentage =
    totalAmount > 0 ? (paidAmount / totalAmount) * 100 : 0;
  const isPaid = paidAmount >= totalAmount;
  const hasPayments = payments.length > 0;

  const getStatusColor = () => {
    if (isPaid) return 'success.main';
    if (paidAmount > 0) return 'warning.main';
    return 'text.secondary';
  };

  const getStatusText = () => {
    if (isPaid)
      return accountType === 'payable'
        ? 'Totalmente Pago'
        : 'Totalmente Recebido';
    if (paidAmount > 0)
      return accountType === 'payable'
        ? 'Parcialmente Pago'
        : 'Parcialmente Recebido';
    return accountType === 'payable' ? 'Não Pago' : 'Não Recebido';
  };

  const timelineContent = isLoading ? (
    <Box sx={{ width: '100%', py: 2 }}>
      <LinearProgress />
    </Box>
  ) : (
    <Stack spacing={{ xs: 2, sm: 2.5 }}>
      <Card variant="outlined" sx={{ bgcolor: 'background.default' }}>
        <CardContent
          sx={{
            p: { xs: 1.5, sm: 2 },
            '&:last-child': { pb: { xs: 1.5, sm: 2 } },
          }}
        >
          <Stack spacing={1.5}>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              spacing={1}
            >
              <Chip
                label={getStatusText()}
                color={getChipColor(isPaid, paidAmount)}
                size="small"
              />
              <Typography
                variant="subtitle1"
                fontWeight={700}
                color={getStatusColor()}
                sx={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {progressPercentage.toFixed(1)}%
              </Typography>
            </Stack>

            <LinearProgress
              variant="determinate"
              value={Math.min(progressPercentage, 100)}
              sx={{
                height: 8,
                borderRadius: 1,
                bgcolor: 'action.hover',
                '& .MuiLinearProgress-bar': {
                  bgcolor: getProgressBarColor(isPaid, paidAmount),
                },
              }}
            />

            <Grid container spacing={1.5}>
              <Grid item xs={12} sm={4}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  display="block"
                >
                  Total
                </Typography>
                <Typography
                  variant="subtitle1"
                  fontWeight={700}
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCurrency(totalAmount)}
                </Typography>
              </Grid>
              <Grid item xs={6} sm={4}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  display="block"
                >
                  {accountType === 'payable' ? 'Pago' : 'Recebido'}
                </Typography>
                <Typography
                  variant="subtitle1"
                  fontWeight={700}
                  color="success.main"
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCurrency(paidAmount)}
                </Typography>
              </Grid>
              <Grid item xs={6} sm={4}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  display="block"
                >
                  Pendente
                </Typography>
                <Typography
                  variant="subtitle1"
                  fontWeight={700}
                  color="warning.main"
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCurrency(pendingAmount)}
                </Typography>
              </Grid>
            </Grid>
          </Stack>
        </CardContent>
      </Card>

      {onAddPayment && !isPaid && (
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={onAddPayment}
          fullWidth
          sx={{ minHeight: 44, py: 1.25 }}
        >
          Adicionar {accountType === 'payable' ? 'Pagamento' : 'Recebimento'}
        </Button>
      )}

      {hasPayments ? (
        <Stack spacing={1.5}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
          >
            <Typography variant="subtitle2" color="text.secondary">
              Histórico de{' '}
              {accountType === 'payable' ? 'Pagamentos' : 'Recebimentos'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {payments.length}{' '}
              {payments.length === 1 ? 'registro' : 'registros'}
            </Typography>
          </Stack>

          <Stack spacing={1.5} sx={{ pl: { xs: 2.5, sm: 3 } }}>
            {payments.map((item, index) => {
              const runningBalance = payments
                .slice(0, index + 1)
                .reduce((sum, p) => sum + p.amount, 0);
              const isLast = index === payments.length - 1;

              return (
                <Card
                  key={item.id}
                  elevation={0}
                  sx={{
                    position: 'relative',
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 2,
                    overflow: 'visible',
                    '&::before': {
                      content: '""',
                      position: 'absolute',
                      left: { xs: -19, sm: -22 },
                      top: 20,
                      width: 12,
                      height: 12,
                      borderRadius: '50%',
                      bgcolor: 'primary.main',
                      border: '2px solid',
                      borderColor: 'background.paper',
                      zIndex: 2,
                    },
                    '&::after': isLast
                      ? {}
                      : {
                          content: '""',
                          position: 'absolute',
                          left: { xs: -14, sm: -17 },
                          top: 32,
                          width: 2,
                          height: 'calc(100% + 12px)',
                          bgcolor: 'divider',
                          zIndex: 1,
                        },
                  }}
                >
                  <CardContent
                    sx={{
                      p: { xs: 1.5, sm: 2 },
                      '&:last-child': { pb: { xs: 1.5, sm: 2 } },
                    }}
                  >
                    <Stack spacing={1.5}>
                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        alignItems="center"
                        spacing={1}
                        flexWrap="wrap"
                        useFlexGap
                      >
                        <Stack
                          direction="row"
                          spacing={1}
                          alignItems="center"
                          flexWrap="wrap"
                          useFlexGap
                        >
                          {item.allocations
                            .filter(allocation => allocation.installmentNumber)
                            .map((allocation, allocIndex) => (
                              <Chip
                                key={
                                  allocation.id ??
                                  `${allocation.installmentNumber}-${allocIndex}`
                                }
                                icon={<ReceiptIcon sx={{ fontSize: 15 }} />}
                                label={`Parcela ${allocation.installmentNumber}`}
                                size="small"
                                variant="outlined"
                                color="primary"
                                sx={{
                                  fontWeight: 600,
                                  fontSize: '0.75rem',
                                  height: 24,
                                }}
                              />
                            ))}
                          <Chip
                            label={
                              paymentMethodLabels[item.paymentMethod] ||
                              item.paymentMethod
                            }
                            size="small"
                            color={
                              paymentMethodColors[item.paymentMethod] ||
                              'default'
                            }
                          />
                        </Stack>
                        {entityName && collapsible && (
                          <Stack
                            direction="row"
                            spacing={0.5}
                            alignItems="center"
                          >
                            <PersonIcon
                              sx={{
                                fontSize: 15,
                                color:
                                  accountType === 'payable'
                                    ? 'error.main'
                                    : 'success.main',
                              }}
                            />
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              {entityName}
                            </Typography>
                          </Stack>
                        )}
                      </Stack>

                      <Box
                        sx={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 1,
                          p: { xs: 1.25, sm: 1.5 },
                          bgcolor: 'background.default',
                          borderRadius: 1.5,
                          border: 1,
                          borderColor: 'divider',
                        }}
                      >
                        <Stack spacing={0.25} minWidth={0}>
                          <Stack
                            direction="row"
                            spacing={0.75}
                            alignItems="center"
                          >
                            <CalendarIcon
                              sx={{ fontSize: 16, color: 'primary.main' }}
                            />
                            <Typography variant="body2" fontWeight={600}>
                              {formatLocalDatetime(item.paymentDate)}
                            </Typography>
                          </Stack>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ pl: 3 }}
                          >
                            {formatRelativeDatetime(item.paymentDate)}
                          </Typography>
                        </Stack>

                        <Stack alignItems="flex-end" spacing={0.25}>
                          <Typography
                            variant="h6"
                            fontWeight={700}
                            color="success.main"
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {formatCurrency(item.amount)}
                          </Typography>
                          <Stack
                            direction="row"
                            spacing={0.5}
                            alignItems="center"
                          >
                            <TrendingUpIcon
                              sx={{ fontSize: 14, color: 'text.secondary' }}
                            />
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              Acum: {formatCurrency(runningBalance)}
                            </Typography>
                          </Stack>
                        </Stack>
                      </Box>

                      {item.reference && (
                        <Stack
                          direction="row"
                          spacing={0.75}
                          alignItems="flex-start"
                        >
                          <ReferenceIcon
                            sx={{
                              fontSize: 16,
                              color: 'primary.main',
                              mt: 0.25,
                            }}
                          />
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ wordBreak: 'break-word' }}
                          >
                            Ref.: {item.reference}
                          </Typography>
                        </Stack>
                      )}

                      {item.notes && (
                        <Paper
                          elevation={0}
                          sx={{
                            p: { xs: 1.25, sm: 1.5 },
                            bgcolor: 'warning.lighter',
                            border: 1,
                            borderColor: 'divider',
                            borderRadius: 1.5,
                          }}
                        >
                          <Stack
                            direction="row"
                            spacing={1}
                            alignItems="flex-start"
                          >
                            <NotesIcon
                              sx={{
                                fontSize: 18,
                                color: 'warning.main',
                                mt: 0.25,
                              }}
                            />
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography
                                variant="caption"
                                fontWeight={600}
                                color="warning.dark"
                                display="block"
                              >
                                Observações
                              </Typography>
                              <Typography
                                variant="body2"
                                color="text.secondary"
                                sx={{ mt: 0.25, wordBreak: 'break-word' }}
                              >
                                {item.notes}
                              </Typography>
                            </Box>
                          </Stack>
                        </Paper>
                      )}
                    </Stack>
                  </CardContent>
                </Card>
              );
            })}
          </Stack>
        </Stack>
      ) : (
        <Alert severity="info" icon={<PaymentIcon />}>
          Nenhum {accountType === 'payable' ? 'pagamento' : 'recebimento'}{' '}
          registrado ainda.
          {onAddPayment && ' Clique no botão acima para adicionar o primeiro.'}
        </Alert>
      )}
    </Stack>
  );

  if (!collapsible) {
    return timelineContent;
  }

  return (
    <Accordion
      expanded={expanded}
      onChange={() => setExpanded(!expanded)}
      sx={{
        border: 1,
        borderColor: 'divider',
        '&:before': { display: 'none' },
        boxShadow: 'none',
      }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        sx={{
          bgcolor: 'background.default',
          '&:hover': { bgcolor: 'action.hover' },
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          spacing={2}
          sx={{ width: '100%', pr: 2 }}
        >
          <PaymentIcon color="primary" />
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="subtitle1" fontWeight={600}>
              Histórico de{' '}
              {accountType === 'payable' ? 'Pagamentos' : 'Recebimentos'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {payments.length}{' '}
              {payments.length === 1 ? 'registro' : 'registros'}
            </Typography>
          </Box>
          <Chip
            label={getStatusText()}
            color={getChipColor(isPaid, paidAmount)}
            size="small"
          />
        </Stack>
      </AccordionSummary>

      <AccordionDetails sx={{ p: { xs: 1.5, sm: 3 } }}>
        {timelineContent}
      </AccordionDetails>
    </Accordion>
  );
};
