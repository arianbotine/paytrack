import React, { useState, useRef, useEffect } from 'react';
import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  IconButton,
  Chip,
  Tooltip,
  Typography,
  CircularProgress,
  Collapse,
  LinearProgress,
  Card,
  CardHeader,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  useMediaQuery,
  useTheme,
  TextField,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import PaymentIcon from '@mui/icons-material/Payment';
import HistoryIcon from '@mui/icons-material/History';
import ExpandMoreIcon from '@mui/icons-material/KeyboardArrowDown';
import ExpandLessIcon from '@mui/icons-material/KeyboardArrowUp';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import EditNoteIcon from '@mui/icons-material/EditNote';
import CommentIcon from '@mui/icons-material/Comment';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import ListAltIcon from '@mui/icons-material/ListAlt';
import AddIcon from '@mui/icons-material/Add';
import { motion, AnimatePresence } from 'framer-motion';
import { StatusChip } from './StatusChip';
import { TableSkeleton, MobileAccountCardsSkeleton } from './TableSkeleton';
import { EmptyState } from './EmptyState';
import { CurrencyField } from './CurrencyField';
import { MobileInstallmentCard } from './MobileInstallmentCard';
import { MobileAccountCardActions } from './MobileAccountCardActions';
import { formatLocalDate } from '../utils/dateUtils';
import { formatCurrency } from '../utils/currencyUtils';
import { computeInstallmentProgress } from '../utils/installmentUtils';

export interface TableInstallmentLineItem {
  id: string;
  description: string;
  amount: number;
}

export interface TableAccountInstallment {
  id: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: number;
  dueDate: string;
  status: 'PENDING' | 'PAID' | 'PARTIAL';
  notes?: string;
  tags?: Array<{ tag: { id: string; name: string; color?: string } }>;
  isOverdue?: boolean;
  lineItems?: TableInstallmentLineItem[];
  lineItemsCount?: number;
}

export interface TableAccountRecord<
  TInstallment extends TableAccountInstallment,
> {
  id: string;
  amount: number;
  nextUnpaidDueDate: string | null;
  nextUnpaidAmount: number | null;
  status: 'PENDING' | 'PAID' | 'PARTIAL';
  category?: { id: string; name: string; color?: string };
  tags: Array<{ tag: { id: string; name: string; color?: string } }>;
  installments: TInstallment[];
}

interface AccountsTableProps<
  TAccount extends TableAccountRecord<TInstallment>,
  TInstallment extends TableAccountInstallment,
> {
  mode: 'payable' | 'receivable';
  accounts: TAccount[];
  isLoading: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
  getCounterpartyName: (account: TAccount) => string;
  getAccountSettledAmount: (account: TAccount) => number;
  getInstallmentSettledAmount: (installment: TInstallment) => number;
  onEdit: (account: TAccount) => void;
  onDelete: (account: TAccount) => void;
  onPayment: (item: TAccount | TInstallment) => void;
  onViewPayments?: (account: TAccount) => void;
  onDeleteInstallment?: (account: TAccount, installment: TInstallment) => void;
  onEditInstallment?: (account: TAccount, installment: TInstallment) => void;
  onAppendInstallments?: (account: TAccount) => void;
  onUpdateInstallment?: (
    account: TAccount,
    installment: TInstallment,
    newAmount: number
  ) => void;
  onUpdateInstallmentDueDate?: (
    account: TAccount,
    installment: TInstallment,
    newDueDate: string
  ) => void;
  focusedAccountId?: string | null;
  focusedInstallmentId?: string | null;
}

const MotionTableRow = motion.create(TableRow);

const MODE_COPY = {
  payable: {
    emptyTitle: 'Nenhuma conta a pagar',
    emptyDescription: 'Crie sua primeira conta a pagar para começar',
    counterpartyColumn: 'Fornecedor & Identificação',
    settledColumn: 'Pago',
    progressLabel: 'parcelas pagas',
    viewSettlementsTooltip: 'Ver pagamentos',
    registerSettlementTooltip: 'Registrar pagamento',
    registerOnInstallmentsTooltip:
      'Registrar pagamento diretamente nas parcelas',
  },
  receivable: {
    emptyTitle: 'Nenhuma conta a receber',
    emptyDescription: 'Crie sua primeira conta a receber para começar',
    counterpartyColumn: 'Cliente & Identificação',
    settledColumn: 'Recebido',
    progressLabel: 'parcelas recebidas',
    viewSettlementsTooltip: 'Ver recebimentos',
    registerSettlementTooltip: 'Registrar recebimento',
    registerOnInstallmentsTooltip:
      'Registrar recebimento diretamente nas parcelas',
  },
};

function getInstallmentTextColor(
  installmentNumber: number,
  totalInstallments: number
): string {
  if (installmentNumber === 1) return 'primary.main';
  if (installmentNumber === totalInstallments) return 'success.main';
  return 'text.primary';
}

function getNextOpenInstallment<TInstallment extends TableAccountInstallment>(
  installments: TInstallment[]
): TInstallment | undefined {
  return [...installments]
    .sort((a, b) => a.installmentNumber - b.installmentNumber)
    .find(installment => installment.status !== 'PAID');
}

export function AccountsTable<
  TAccount extends TableAccountRecord<TInstallment>,
  TInstallment extends TableAccountInstallment,
>({
  mode,
  accounts,
  isLoading,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  getCounterpartyName,
  getAccountSettledAmount,
  getInstallmentSettledAmount,
  onEdit,
  onDelete,
  onPayment,
  onViewPayments,
  onDeleteInstallment,
  onEditInstallment,
  onAppendInstallments,
  onUpdateInstallment,
  onUpdateInstallmentDueDate,
  focusedAccountId,
  focusedInstallmentId,
}: AccountsTableProps<TAccount, TInstallment>) {
  const copy = MODE_COPY[mode];
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const scrolledFocusKeyRef = useRef<string | null>(null);
  const [editingInstallment, setEditingInstallment] = useState<string | null>(
    null
  );
  const [editAmount, setEditAmount] = useState<number | null>(null);
  const [editingDueDate, setEditingDueDate] = useState<string | null>(null);
  const [editDueDate, setEditDueDate] = useState<string>('');

  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusedAccountId) {
      scrolledFocusKeyRef.current = null;
      return;
    }

    const matchingAccount = accounts.find(
      account => account.id === focusedAccountId
    );
    if (!matchingAccount) return;

    setExpandedRows(prev => {
      if (prev.has(focusedAccountId)) return prev;
      const next = new Set(prev);
      next.add(focusedAccountId);
      return next;
    });

    const focusKey = `${focusedAccountId}:${focusedInstallmentId ?? ''}`;
    if (scrolledFocusKeyRef.current === focusKey) return;
    scrolledFocusKeyRef.current = focusKey;

    const timer = window.setTimeout(() => {
      const targetSelector = focusedInstallmentId
        ? `[data-installment-id="${focusedInstallmentId}"]`
        : `[data-account-id="${focusedAccountId}"]`;
      const targetEl = document.querySelector(targetSelector);
      if (targetEl instanceof HTMLElement) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [accounts, focusedAccountId, focusedInstallmentId]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          onLoadMore?.();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, onLoadMore]);

  const toggleRow = (id: string) => {
    setExpandedRows(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const hasInstallments = (account: TAccount) =>
    account.installments && account.installments.length > 0;

  const hasOpenInstallment = (account: TAccount): boolean =>
    account.status !== 'PAID' &&
    account.installments.some(
      installment =>
        installment.status !== 'PAID' &&
        installment.amount > getInstallmentSettledAmount(installment)
    );

  const handleStartEdit = (installment: TInstallment) => {
    setEditingInstallment(installment.id);
    setEditAmount(installment.amount);
  };

  const handleCancelEdit = () => {
    setEditingInstallment(null);
    setEditAmount(null);
    setEditingDueDate(null);
    setEditDueDate('');
  };

  const handleSaveEdit = (account: TAccount, installment: TInstallment) => {
    if (editAmount && editAmount > 0 && onUpdateInstallment) {
      onUpdateInstallment(account, installment, editAmount);
      handleCancelEdit();
    }
  };

  const handleStartEditDueDate = (installment: TInstallment) => {
    setEditingDueDate(installment.id);
    setEditDueDate(installment.dueDate);
  };

  const handleSaveEditDueDate = (
    account: TAccount,
    installment: TInstallment
  ) => {
    if (
      editDueDate &&
      editDueDate.trim() !== '' &&
      editDueDate !== installment.dueDate &&
      onUpdateInstallmentDueDate
    ) {
      onUpdateInstallmentDueDate(account, installment, editDueDate);
    }
    handleCancelEdit();
  };

  const renderMobileContent = () => {
    if (isLoading) {
      return <MobileAccountCardsSkeleton />;
    }
    if (accounts.length === 0) {
      return (
        <Paper sx={{ p: 4 }}>
          <EmptyState
            variant="empty"
            title={copy.emptyTitle}
            description={copy.emptyDescription}
          />
        </Paper>
      );
    }
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <AnimatePresence mode="popLayout">
          {accounts.map((account, index) => {
            const counterpartyName = getCounterpartyName(account);
            const installments = account.installments || [];
            const progress = hasInstallments(account)
              ? computeInstallmentProgress(installments)
              : null;
            const nextOpenInstallment = getNextOpenInstallment(installments);
            const hasOverdueInstallment = installments.some(
              inst => inst.isOverdue && inst.status !== 'PAID'
            );

            return (
              <motion.div
                key={account.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ delay: index * 0.03, duration: 0.2 }}
              >
                <Card>
                  <CardHeader
                    sx={{ pb: 1 }}
                    title={
                      <Box>
                        <Typography variant="subtitle1" fontWeight={600}>
                          {counterpartyName}
                        </Typography>
                      </Box>
                    }
                    subheader={
                      <Box sx={{ mt: 1 }}>
                        {(account.category || account.tags.length > 0) && (
                          <Box
                            sx={{
                              display: 'flex',
                              gap: 0.75,
                              alignItems: 'center',
                              flexWrap: 'wrap',
                            }}
                          >
                            {account.category && (
                              <Chip
                                label={account.category.name}
                                size="small"
                                sx={{
                                  bgcolor: account.category.color,
                                  color: 'white',
                                  fontWeight: 500,
                                }}
                              />
                            )}
                            {account.tags.map(({ tag }) => (
                              <Chip
                                key={tag.id}
                                label={tag.name}
                                size="small"
                                variant="outlined"
                                sx={{
                                  borderColor: tag.color,
                                  color: tag.color,
                                }}
                              />
                            ))}
                          </Box>
                        )}
                        <Typography
                          variant="body2"
                          color={
                            hasOverdueInstallment
                              ? 'error.main'
                              : 'text.secondary'
                          }
                          fontWeight={hasOverdueInstallment ? 500 : 400}
                          sx={{ mt: 1, fontVariantNumeric: 'tabular-nums' }}
                        >
                          Vencimento:{' '}
                          {account.nextUnpaidDueDate
                            ? formatLocalDate(account.nextUnpaidDueDate)
                            : '-'}
                        </Typography>
                        <Box
                          sx={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 1,
                            mt: 1,
                            alignItems: 'center',
                            flexWrap: 'wrap',
                          }}
                        >
                          {account.nextUnpaidAmount !== null &&
                          account.nextUnpaidAmount !== account.amount ? (
                            <Box>
                              <Typography
                                variant="h6"
                                color="primary"
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                              >
                                {formatCurrency(account.nextUnpaidAmount)}
                              </Typography>
                              <Typography
                                variant="caption"
                                sx={{
                                  color: 'text.secondary',
                                  display: 'block',
                                  mt: -0.5,
                                  fontWeight: 500,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                Total: {formatCurrency(account.amount)}
                              </Typography>
                            </Box>
                          ) : (
                            <Typography
                              variant="h6"
                              color="primary"
                              sx={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {formatCurrency(account.amount)}
                            </Typography>
                          )}
                          <StatusChip
                            status={account.status}
                            type={mode}
                            isOverdue={hasOverdueInstallment}
                          />
                        </Box>
                        {hasInstallments(account) && progress && (
                          <Box sx={{ mt: 1.5 }}>
                            <Box
                              sx={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                mb: 0.5,
                              }}
                            >
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                              >
                                {progress.paidCount}/{progress.totalCount}{' '}
                                {copy.progressLabel}
                              </Typography>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                              >
                                {progress.percentage}%
                              </Typography>
                            </Box>
                            <LinearProgress
                              variant="determinate"
                              value={progress.percentage}
                              sx={{ height: 6, borderRadius: 1 }}
                            />
                          </Box>
                        )}
                      </Box>
                    }
                  />

                  <MobileAccountCardActions
                    accountType={mode}
                    entityName={counterpartyName}
                    accountStatus={account.status}
                    settledAmount={getAccountSettledAmount(account)}
                    totalInstallments={installments.length}
                    nextOpenInstallmentNumber={
                      nextOpenInstallment?.installmentNumber
                    }
                    onPrimaryPayment={
                      nextOpenInstallment
                        ? () => onPayment(nextOpenInstallment)
                        : account.status !== 'PAID'
                          ? () => onPayment(account)
                          : undefined
                    }
                    onEdit={() => onEdit(account)}
                    onViewPayments={
                      onViewPayments ? () => onViewPayments(account) : undefined
                    }
                    onDelete={() => onDelete(account)}
                  />

                  {hasInstallments(account) && (
                    <Accordion
                      disableGutters
                      elevation={0}
                      expanded={expandedRows.has(account.id)}
                      onChange={() => toggleRow(account.id)}
                    >
                      <AccordionSummary
                        expandIcon={<ExpandMoreIcon />}
                        sx={{ minHeight: 48 }}
                      >
                        <Typography variant="body2" fontWeight={600}>
                          Ver Parcelas ({installments.length})
                        </Typography>
                      </AccordionSummary>
                      <AccordionDetails
                        sx={{ px: { xs: 1.5, sm: 2 }, pt: 0.5, pb: 1.5 }}
                      >
                        {onAppendInstallments &&
                          hasOpenInstallment(account) && (
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<AddIcon />}
                              onClick={() => onAppendInstallments(account)}
                              sx={{ mb: 1.5, minHeight: 40 }}
                              fullWidth
                            >
                              Adicionar parcelas
                            </Button>
                          )}
                        {installments.map(installment => {
                          const isFocusedInstallment =
                            focusedInstallmentId === installment.id;
                          return (
                            <Box
                              key={installment.id}
                              data-installment-id={installment.id}
                              data-focused={
                                isFocusedInstallment ? 'true' : undefined
                              }
                              sx={
                                isFocusedInstallment
                                  ? {
                                      borderRadius: 2,
                                      outline: 2,
                                      outlineColor: 'primary.main',
                                      outlineOffset: 1,
                                      bgcolor: 'primary.lighter',
                                      mb: 1,
                                    }
                                  : undefined
                              }
                            >
                              <MobileInstallmentCard
                                accountType={mode}
                                installment={{
                                  id: installment.id,
                                  installmentNumber:
                                    installment.installmentNumber,
                                  amount: installment.amount,
                                  settledAmount:
                                    getInstallmentSettledAmount(installment),
                                  dueDate: installment.dueDate,
                                  status: installment.status,
                                  isOverdue: installment.isOverdue,
                                  notes: installment.notes,
                                  tags: installment.tags,
                                  lineItemsCount: installment.lineItemsCount,
                                }}
                                totalInstallments={installments.length}
                                onPayment={() => onPayment(installment)}
                                onEdit={
                                  onEditInstallment
                                    ? () =>
                                        onEditInstallment(account, installment)
                                    : undefined
                                }
                                onViewPayments={
                                  onViewPayments
                                    ? () => onViewPayments(account)
                                    : undefined
                                }
                                onDelete={
                                  onDeleteInstallment
                                    ? () =>
                                        onDeleteInstallment(
                                          account,
                                          installment
                                        )
                                    : undefined
                                }
                              />
                            </Box>
                          );
                        })}
                      </AccordionDetails>
                    </Accordion>
                  )}
                </Card>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </Box>
    );
  };

  return (
    <Box>
      {isMobile ? (
        <Box>{renderMobileContent()}</Box>
      ) : (
        <TableContainer
          component={Paper}
          sx={{ borderRadius: 2, overflow: 'hidden' }}
        >
          <Table>
            <TableHead>
              <TableRow>
                <TableCell width={48} />
                <TableCell>{copy.counterpartyColumn}</TableCell>
                <TableCell align="right">Valor</TableCell>
                <TableCell>Próximo vencimento</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Ações</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {isLoading && <TableSkeleton columns={6} rows={5} />}
              {!isLoading && accounts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState
                      variant="empty"
                      title={copy.emptyTitle}
                      description={copy.emptyDescription}
                    />
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && accounts.length > 0 && (
                <AnimatePresence mode="popLayout">
                  {accounts.map((account, index) => {
                    const isExpanded = expandedRows.has(account.id);
                    const installments = account.installments || [];
                    const progress = hasInstallments(account)
                      ? computeInstallmentProgress(installments)
                      : null;
                    const accountSettled = getAccountSettledAmount(account);

                    return (
                      <React.Fragment key={account.id}>
                        <MotionTableRow
                          hover
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ delay: index * 0.03, duration: 0.2 }}
                        >
                          <TableCell>
                            {hasInstallments(account) && (
                              <IconButton
                                size="small"
                                onClick={() => toggleRow(account.id)}
                              >
                                {isExpanded ? (
                                  <ExpandLessIcon />
                                ) : (
                                  <ExpandMoreIcon />
                                )}
                              </IconButton>
                            )}
                          </TableCell>
                          <TableCell>
                            <Box
                              sx={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 0.5,
                              }}
                            >
                              <Typography fontWeight="600" fontSize="0.9rem">
                                {getCounterpartyName(account)}
                              </Typography>

                              <Box
                                sx={{
                                  display: 'flex',
                                  gap: 0.5,
                                  flexWrap: 'wrap',
                                  alignItems: 'center',
                                }}
                              >
                                {account.category && (
                                  <Chip
                                    label={account.category.name}
                                    size="small"
                                    sx={{
                                      bgcolor:
                                        account.category.color || '#6B7280',
                                      color: 'white',
                                      fontWeight: 600,
                                      fontSize: '0.7rem',
                                      height: 22,
                                    }}
                                  />
                                )}
                                {account.tags.map(({ tag }) => (
                                  <Chip
                                    key={tag.id}
                                    label={tag.name}
                                    size="small"
                                    variant="outlined"
                                    sx={{
                                      borderColor: tag.color || '#3B82F6',
                                      color: tag.color || '#3B82F6',
                                      fontSize: '0.7rem',
                                      height: 22,
                                      fontWeight: 500,
                                    }}
                                  />
                                ))}
                              </Box>

                              {hasInstallments(account) && progress && (
                                <Box sx={{ mt: 0.5, maxWidth: 300 }}>
                                  <Box
                                    sx={{
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      mb: 0.5,
                                    }}
                                  >
                                    <Typography
                                      variant="caption"
                                      color="text.secondary"
                                      fontWeight={500}
                                    >
                                      {progress.paidCount}/{progress.totalCount}{' '}
                                      parcelas
                                    </Typography>
                                    <Typography
                                      variant="caption"
                                      color="text.secondary"
                                      fontWeight={600}
                                    >
                                      {progress.percentage}%
                                    </Typography>
                                  </Box>
                                  <LinearProgress
                                    variant="determinate"
                                    value={progress.percentage}
                                    sx={{
                                      height: 6,
                                      borderRadius: 1,
                                      bgcolor: 'grey.200',
                                      '& .MuiLinearProgress-bar': {
                                        borderRadius: 1,
                                      },
                                    }}
                                  />
                                </Box>
                              )}
                            </Box>
                          </TableCell>
                          <TableCell align="right">
                            {account.nextUnpaidAmount !== null &&
                            account.nextUnpaidAmount !== account.amount ? (
                              <Box
                                sx={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'flex-end',
                                }}
                              >
                                <Typography fontWeight="medium">
                                  {formatCurrency(account.nextUnpaidAmount)}
                                </Typography>
                                <Typography
                                  variant="caption"
                                  sx={{
                                    color: 'text.secondary',
                                    fontWeight: 500,
                                  }}
                                >
                                  Total: {formatCurrency(account.amount)}
                                </Typography>
                              </Box>
                            ) : (
                              <Typography fontWeight="medium">
                                {formatCurrency(account.amount)}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Box
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                              }}
                            >
                              {account.nextUnpaidDueDate ? (
                                <>
                                  <Typography variant="body2">
                                    {formatLocalDate(account.nextUnpaidDueDate)}
                                  </Typography>
                                  {account.installments?.some(
                                    inst =>
                                      inst.isOverdue && inst.status !== 'PAID'
                                  ) && (
                                    <Chip
                                      label="Vencido"
                                      size="small"
                                      color="error"
                                      sx={{
                                        height: 20,
                                        fontSize: '0.65rem',
                                        fontWeight: 600,
                                        animation:
                                          'pulse 2s ease-in-out infinite',
                                        '@media (prefers-reduced-motion: reduce)':
                                          { animation: 'none' },
                                        '@keyframes pulse': {
                                          '0%, 100%': { opacity: 1 },
                                          '50%': { opacity: 0.7 },
                                        },
                                      }}
                                    />
                                  )}
                                </>
                              ) : (
                                '-'
                              )}
                            </Box>
                          </TableCell>
                          <TableCell>
                            <StatusChip status={account.status} type={mode} />
                          </TableCell>
                          <TableCell align="right">
                            <Box
                              sx={{
                                display: 'flex',
                                gap: 0.5,
                                justifyContent: 'flex-end',
                              }}
                            >
                              <Tooltip title="Editar">
                                <IconButton
                                  size="small"
                                  color="primary"
                                  onClick={() => onEdit(account)}
                                >
                                  <EditIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              {onViewPayments && accountSettled > 0 && (
                                <Tooltip title={copy.viewSettlementsTooltip}>
                                  <IconButton
                                    size="small"
                                    color="info"
                                    onClick={() => onViewPayments(account)}
                                  >
                                    <HistoryIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              <Tooltip
                                title={
                                  account.installments?.length > 1
                                    ? copy.registerOnInstallmentsTooltip
                                    : copy.registerSettlementTooltip
                                }
                              >
                                <span>
                                  <IconButton
                                    size="small"
                                    color="success"
                                    onClick={() => {
                                      if (account.installments?.length === 1) {
                                        onPayment(account.installments[0]);
                                      } else {
                                        onPayment(account);
                                      }
                                    }}
                                    disabled={
                                      account.status === 'PAID' ||
                                      account.installments?.length > 1
                                    }
                                  >
                                    <PaymentIcon fontSize="small" />
                                  </IconButton>
                                </span>
                              </Tooltip>
                              <Tooltip title="Excluir">
                                <span>
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() => onDelete(account)}
                                  >
                                    <DeleteIcon fontSize="small" />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            </Box>
                          </TableCell>
                        </MotionTableRow>

                        {hasInstallments(account) && (
                          <TableRow>
                            <TableCell
                              style={{ paddingBottom: 0, paddingTop: 0 }}
                              colSpan={6}
                            >
                              <Collapse
                                in={isExpanded}
                                timeout="auto"
                                unmountOnExit
                              >
                                <Box sx={{ margin: 2 }}>
                                  <Typography
                                    variant="subtitle2"
                                    gutterBottom
                                    component="div"
                                  >
                                    Parcelas
                                  </Typography>
                                  {onAppendInstallments &&
                                    hasOpenInstallment(account) && (
                                      <Button
                                        size="small"
                                        startIcon={<AddIcon />}
                                        onClick={() =>
                                          onAppendInstallments(account)
                                        }
                                        sx={{ mb: 1 }}
                                      >
                                        Adicionar parcelas
                                      </Button>
                                    )}
                                  <Table size="small">
                                    <TableHead>
                                      <TableRow>
                                        <TableCell>Parcela</TableCell>
                                        <TableCell align="right">
                                          Valor
                                        </TableCell>
                                        <TableCell>Vencimento</TableCell>
                                        <TableCell>Status</TableCell>
                                        <TableCell align="right">
                                          {copy.settledColumn}
                                        </TableCell>
                                        <TableCell>Tags</TableCell>
                                        <TableCell>Obs</TableCell>
                                        <TableCell align="right">
                                          Ações
                                        </TableCell>
                                      </TableRow>
                                    </TableHead>
                                    <TableBody>
                                      {installments.map(installment => {
                                        const installmentSettled =
                                          getInstallmentSettledAmount(
                                            installment
                                          );
                                        const isFocusedInstallment =
                                          focusedInstallmentId ===
                                          installment.id;
                                        return (
                                          <TableRow
                                            key={installment.id}
                                            data-installment-id={installment.id}
                                            data-focused={
                                              isFocusedInstallment
                                                ? 'true'
                                                : undefined
                                            }
                                            sx={
                                              isFocusedInstallment
                                                ? {
                                                    bgcolor: 'primary.lighter',
                                                    boxShadow: theme =>
                                                      `inset 3px 0 0 ${theme.palette.primary.main}`,
                                                  }
                                                : undefined
                                            }
                                          >
                                            <TableCell>
                                              <Box
                                                sx={{
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  gap: 1,
                                                }}
                                              >
                                                <Typography
                                                  variant="body2"
                                                  fontWeight="bold"
                                                  color={getInstallmentTextColor(
                                                    installment.installmentNumber,
                                                    installments.length
                                                  )}
                                                >
                                                  {installment.installmentNumber ===
                                                    1 && '🏁'}
                                                  {installment.installmentNumber ===
                                                    installments.length && '🎯'}
                                                  {
                                                    installment.installmentNumber
                                                  }
                                                  /{installments.length}
                                                </Typography>
                                                {installment.installmentNumber ===
                                                  1 && (
                                                  <Chip
                                                    label="1ª"
                                                    size="small"
                                                    color="primary"
                                                    variant="outlined"
                                                    sx={{
                                                      fontSize: '0.65rem',
                                                      height: '16px',
                                                      minWidth: '24px',
                                                    }}
                                                  />
                                                )}
                                                {installment.installmentNumber ===
                                                  installments.length && (
                                                  <Chip
                                                    label="Última"
                                                    size="small"
                                                    color="success"
                                                    variant="outlined"
                                                    sx={{
                                                      fontSize: '0.65rem',
                                                      height: '16px',
                                                    }}
                                                  />
                                                )}
                                                {(installment.lineItemsCount ??
                                                  0) > 0 && (
                                                  <Tooltip
                                                    arrow
                                                    title={
                                                      <Box>
                                                        <Typography
                                                          variant="caption"
                                                          fontWeight={600}
                                                          display="block"
                                                          sx={{ mb: 0.5 }}
                                                        >
                                                          {
                                                            installment.lineItemsCount
                                                          }{' '}
                                                          {installment.lineItemsCount ===
                                                          1
                                                            ? 'item detalhado'
                                                            : 'itens detalhados'}
                                                        </Typography>
                                                        {(
                                                          installment.lineItems ??
                                                          []
                                                        )
                                                          .slice(0, 5)
                                                          .map(li => (
                                                            <Typography
                                                              key={li.id}
                                                              variant="caption"
                                                              display="block"
                                                              sx={{
                                                                opacity: 0.85,
                                                              }}
                                                            >
                                                              • {li.description}{' '}
                                                              —{' '}
                                                              {formatCurrency(
                                                                li.amount
                                                              )}
                                                            </Typography>
                                                          ))}
                                                        {(installment.lineItemsCount ??
                                                          0) > 5 && (
                                                          <Typography
                                                            variant="caption"
                                                            display="block"
                                                            sx={{
                                                              mt: 0.5,
                                                              opacity: 0.6,
                                                            }}
                                                          >
                                                            ...e mais{' '}
                                                            {(installment.lineItemsCount ??
                                                              0) - 5}
                                                          </Typography>
                                                        )}
                                                      </Box>
                                                    }
                                                  >
                                                    <Chip
                                                      icon={
                                                        <ListAltIcon
                                                          sx={{
                                                            fontSize:
                                                              '0.75rem !important',
                                                          }}
                                                        />
                                                      }
                                                      label={
                                                        installment.lineItemsCount
                                                      }
                                                      size="small"
                                                      color="secondary"
                                                      variant="outlined"
                                                      sx={{
                                                        fontSize: '0.65rem',
                                                        height: 18,
                                                        cursor: 'default',
                                                        '& .MuiChip-icon': {
                                                          ml: '4px',
                                                        },
                                                      }}
                                                    />
                                                  </Tooltip>
                                                )}
                                              </Box>
                                            </TableCell>
                                            <TableCell align="right">
                                              <Box
                                                sx={{
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  justifyContent: 'flex-end',
                                                  gap: 0.5,
                                                }}
                                              >
                                                {editingInstallment ===
                                                installment.id ? (
                                                  <>
                                                    <CurrencyField
                                                      size="small"
                                                      value={editAmount}
                                                      onChange={setEditAmount}
                                                      sx={{
                                                        width: '140px',
                                                        '& input': {
                                                          textAlign: 'right',
                                                          fontSize: '0.875rem',
                                                          padding: '4px 8px',
                                                        },
                                                      }}
                                                      autoFocus
                                                    />
                                                    <Tooltip title="Salvar">
                                                      <IconButton
                                                        size="small"
                                                        color="success"
                                                        onClick={() =>
                                                          handleSaveEdit(
                                                            account,
                                                            installment
                                                          )
                                                        }
                                                      >
                                                        <CheckIcon fontSize="small" />
                                                      </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Cancelar">
                                                      <IconButton
                                                        size="small"
                                                        color="error"
                                                        onClick={
                                                          handleCancelEdit
                                                        }
                                                      >
                                                        <CloseIcon fontSize="small" />
                                                      </IconButton>
                                                    </Tooltip>
                                                  </>
                                                ) : (
                                                  <>
                                                    <Typography variant="body2">
                                                      {formatCurrency(
                                                        installment.amount
                                                      )}
                                                    </Typography>
                                                    {onUpdateInstallment &&
                                                      installment.status ===
                                                        'PENDING' && (
                                                        <Tooltip title="Editar valor">
                                                          <IconButton
                                                            size="small"
                                                            onClick={() =>
                                                              handleStartEdit(
                                                                installment
                                                              )
                                                            }
                                                            sx={{
                                                              ml: 0.5,
                                                              padding: 0.5,
                                                            }}
                                                          >
                                                            <EditIcon
                                                              sx={{
                                                                fontSize: 16,
                                                              }}
                                                            />
                                                          </IconButton>
                                                        </Tooltip>
                                                      )}
                                                  </>
                                                )}
                                              </Box>
                                            </TableCell>
                                            <TableCell>
                                              <Box
                                                sx={{
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  gap: 1,
                                                }}
                                              >
                                                {editingDueDate ===
                                                installment.id ? (
                                                  <Box
                                                    sx={{
                                                      display: 'flex',
                                                      alignItems: 'center',
                                                      gap: 0.5,
                                                    }}
                                                  >
                                                    <TextField
                                                      type="date"
                                                      size="small"
                                                      value={editDueDate}
                                                      onChange={e =>
                                                        setEditDueDate(
                                                          e.target.value
                                                        )
                                                      }
                                                      sx={{
                                                        width: '140px',
                                                        '& input': {
                                                          fontSize: '0.875rem',
                                                          padding: '4px 8px',
                                                        },
                                                      }}
                                                      autoFocus
                                                      InputLabelProps={{
                                                        shrink: true,
                                                      }}
                                                    />
                                                    <Tooltip title="Salvar">
                                                      <IconButton
                                                        size="small"
                                                        color="success"
                                                        onClick={() =>
                                                          handleSaveEditDueDate(
                                                            account,
                                                            installment
                                                          )
                                                        }
                                                      >
                                                        <CheckIcon fontSize="small" />
                                                      </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Cancelar">
                                                      <IconButton
                                                        size="small"
                                                        color="error"
                                                        onClick={
                                                          handleCancelEdit
                                                        }
                                                      >
                                                        <CloseIcon fontSize="small" />
                                                      </IconButton>
                                                    </Tooltip>
                                                  </Box>
                                                ) : (
                                                  <>
                                                    <Typography variant="body2">
                                                      {formatLocalDate(
                                                        installment.dueDate
                                                      )}
                                                    </Typography>
                                                    {installment.isOverdue &&
                                                      installment.status !==
                                                        'PAID' && (
                                                        <Chip
                                                          label="Vencido"
                                                          size="small"
                                                          color="error"
                                                          sx={{
                                                            height: 18,
                                                            fontSize: '0.65rem',
                                                            fontWeight: 600,
                                                            animation:
                                                              'pulse 2s ease-in-out infinite',
                                                            '@media (prefers-reduced-motion: reduce)':
                                                              {
                                                                animation:
                                                                  'none',
                                                              },
                                                            '@keyframes pulse':
                                                              {
                                                                '0%, 100%': {
                                                                  opacity: 1,
                                                                },
                                                                '50%': {
                                                                  opacity: 0.7,
                                                                },
                                                              },
                                                          }}
                                                        />
                                                      )}
                                                    {onUpdateInstallmentDueDate &&
                                                      installment.status ===
                                                        'PENDING' && (
                                                        <Tooltip title="Editar data">
                                                          <IconButton
                                                            size="small"
                                                            onClick={() =>
                                                              handleStartEditDueDate(
                                                                installment
                                                              )
                                                            }
                                                            sx={{
                                                              ml: 0.5,
                                                              padding: 0.5,
                                                            }}
                                                          >
                                                            <EditIcon
                                                              sx={{
                                                                fontSize: 16,
                                                              }}
                                                            />
                                                          </IconButton>
                                                        </Tooltip>
                                                      )}
                                                  </>
                                                )}
                                              </Box>
                                            </TableCell>
                                            <TableCell>
                                              <StatusChip
                                                status={installment.status}
                                                type={mode}
                                              />
                                            </TableCell>
                                            <TableCell align="right">
                                              {installmentSettled > 0 ? (
                                                <Typography
                                                  variant="body2"
                                                  color="success.main"
                                                  fontWeight="medium"
                                                >
                                                  {formatCurrency(
                                                    installmentSettled
                                                  )}
                                                </Typography>
                                              ) : (
                                                <Typography
                                                  variant="body2"
                                                  color="text.secondary"
                                                >
                                                  —
                                                </Typography>
                                              )}
                                            </TableCell>
                                            <TableCell>
                                              {installment.tags &&
                                              installment.tags.length > 0 ? (
                                                <Tooltip
                                                  title={
                                                    <Box>
                                                      {installment.tags
                                                        .slice(0, 10)
                                                        .map(t => (
                                                          <Chip
                                                            key={t.tag.id}
                                                            label={t.tag.name}
                                                            size="small"
                                                            sx={{
                                                              m: 0.25,
                                                              bgcolor:
                                                                t.tag.color ||
                                                                '#e0e0e0',
                                                              color: '#fff',
                                                            }}
                                                          />
                                                        ))}
                                                      {installment.tags.length >
                                                        10 && (
                                                        <Typography
                                                          variant="caption"
                                                          sx={{
                                                            mt: 0.5,
                                                            display: 'block',
                                                          }}
                                                        >
                                                          ...e mais{' '}
                                                          {installment.tags
                                                            .length - 10}{' '}
                                                          tags
                                                        </Typography>
                                                      )}
                                                    </Box>
                                                  }
                                                >
                                                  <Chip
                                                    icon={<LocalOfferIcon />}
                                                    label={`+${installment.tags.length}`}
                                                    size="small"
                                                    color="primary"
                                                    variant="outlined"
                                                  />
                                                </Tooltip>
                                              ) : (
                                                <Typography
                                                  variant="body2"
                                                  color="text.secondary"
                                                >
                                                  —
                                                </Typography>
                                              )}
                                            </TableCell>
                                            <TableCell>
                                              {installment.notes ? (
                                                <Tooltip
                                                  title={installment.notes}
                                                >
                                                  <CommentIcon
                                                    fontSize="small"
                                                    color="action"
                                                  />
                                                </Tooltip>
                                              ) : (
                                                <Typography
                                                  variant="body2"
                                                  color="text.secondary"
                                                >
                                                  —
                                                </Typography>
                                              )}
                                            </TableCell>
                                            <TableCell align="right">
                                              <Box
                                                sx={{
                                                  display: 'flex',
                                                  gap: 0.5,
                                                  justifyContent: 'flex-end',
                                                }}
                                              >
                                                {onViewPayments &&
                                                  installmentSettled > 0 && (
                                                    <Tooltip
                                                      title={
                                                        copy.viewSettlementsTooltip
                                                      }
                                                    >
                                                      <IconButton
                                                        size="small"
                                                        color="info"
                                                        onClick={() =>
                                                          onViewPayments(
                                                            account
                                                          )
                                                        }
                                                      >
                                                        <HistoryIcon fontSize="small" />
                                                      </IconButton>
                                                    </Tooltip>
                                                  )}
                                                {onEditInstallment && (
                                                  <Tooltip title="Editar parcela completa">
                                                    <IconButton
                                                      size="small"
                                                      onClick={() =>
                                                        onEditInstallment(
                                                          account,
                                                          installment
                                                        )
                                                      }
                                                    >
                                                      <EditNoteIcon fontSize="small" />
                                                    </IconButton>
                                                  </Tooltip>
                                                )}
                                                <Tooltip
                                                  title={
                                                    copy.registerSettlementTooltip
                                                  }
                                                >
                                                  <span>
                                                    <IconButton
                                                      size="small"
                                                      color="success"
                                                      onClick={() =>
                                                        onPayment(installment)
                                                      }
                                                      disabled={
                                                        installment.status ===
                                                        'PAID'
                                                      }
                                                    >
                                                      <PaymentIcon fontSize="small" />
                                                    </IconButton>
                                                  </span>
                                                </Tooltip>
                                                {onDeleteInstallment &&
                                                  installment.status ===
                                                    'PENDING' &&
                                                  installments.length > 1 && (
                                                    <Tooltip title="Excluir parcela">
                                                      <IconButton
                                                        size="small"
                                                        color="error"
                                                        onClick={() =>
                                                          onDeleteInstallment(
                                                            account,
                                                            installment
                                                          )
                                                        }
                                                      >
                                                        <DeleteIcon fontSize="small" />
                                                      </IconButton>
                                                    </Tooltip>
                                                  )}
                                              </Box>
                                            </TableCell>
                                          </TableRow>
                                        );
                                      })}
                                    </TableBody>
                                  </Table>
                                </Box>
                              </Collapse>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    );
                  })}
                </AnimatePresence>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Box
        ref={sentinelRef}
        sx={{ py: 2, display: 'flex', justifyContent: 'center' }}
      >
        {isFetchingNextPage && <CircularProgress size={28} />}
        {!isLoading && !hasNextPage && accounts.length > 0 && (
          <Typography variant="caption" color="text.secondary">
            Todos os registros foram carregados
          </Typography>
        )}
      </Box>
    </Box>
  );
}
