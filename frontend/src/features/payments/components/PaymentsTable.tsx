import React, { useState, useRef, useEffect } from 'react';
import {
  Box,
  Button,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
  IconButton,
  Chip,
  Tooltip,
  Typography,
  Collapse,
  Stack,
  Skeleton,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import ExpandMoreIcon from '@mui/icons-material/KeyboardArrowDown';
import ExpandLessIcon from '@mui/icons-material/KeyboardArrowUp';
import ReceiptIcon from '@mui/icons-material/Receipt';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import NotesIcon from '@mui/icons-material/Notes';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { TableSkeleton, EmptyState } from '../../../shared/components';
import {
  formatRelativeDatetime,
  formatLocalDatetime,
} from '../../../shared/utils/dateUtils';
import { formatCurrency } from '../../../shared/utils/currencyUtils';
import { useUIStore } from '../../../lib/stores/uiStore';
import { getMethodLabel, type Payment } from '../types';
import {
  PAYMENT_VISUAL_CONFIG,
  buildAccountDeepLink,
  getAllocationCounterpartName,
  getAllocationInstallmentLabel,
  resolvePaymentVisualKind,
} from '../utils/paymentVisuals';
import { MobilePaymentCard } from './MobilePaymentCard';

interface PaymentsTableProps {
  payments: Payment[];
  isLoading: boolean;
  isError: boolean;
  hasActiveFilters: boolean;
  canEdit: boolean;
  canDelete: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
  onRetry: () => void;
  onClearFilters: () => void;
  onEdit: (payment: Payment) => void;
  onDelete: (payment: Payment) => void;
}

const MotionTableRow = motion.create(TableRow);

function copyReferenceToClipboard(
  reference: string,
  showNotification: (message: string, severity: 'success' | 'error') => void
) {
  if (!navigator.clipboard?.writeText) {
    showNotification('Não foi possível copiar a referência.', 'error');
    return;
  }
  navigator.clipboard.writeText(reference).then(
    () => showNotification('Referência copiada!', 'success'),
    () => showNotification('Não foi possível copiar a referência.', 'error')
  );
}

function getAmountPrefix(kind: ReturnType<typeof resolvePaymentVisualKind>) {
  if (kind === 'payable') return '- ';
  if (kind === 'receivable') return '+ ';
  return '';
}

const PaymentRow = React.forwardRef<
  HTMLTableRowElement,
  {
    payment: Payment;
    canEdit: boolean;
    canDelete: boolean;
    onEdit: (payment: Payment) => void;
    onDelete: (payment: Payment) => void;
    onOpenAccount: (path: string) => void;
    onCopyReference: (reference: string) => void;
  }
>(
  (
    {
      payment,
      canEdit,
      canDelete,
      onEdit,
      onDelete,
      onOpenAccount,
      onCopyReference,
    },
    ref
  ) => {
    const [expanded, setExpanded] = useState(false);
    const allocations = payment.allocations ?? [];
    const hasMultipleAllocations = allocations.length > 1;
    const allocation = allocations[0];
    const kind = resolvePaymentVisualKind(payment);
    const visualConfig = PAYMENT_VISUAL_CONFIG[kind];
    const counterpart = getAllocationCounterpartName(allocation);
    const installmentLabel = getAllocationInstallmentLabel(allocation);
    const accountLink = hasMultipleAllocations
      ? null
      : buildAccountDeepLink(allocation);
    const formattedAmount = formatCurrency(payment.amount);
    const actionContext = `${counterpart}, ${formattedAmount}`;

    return (
      <>
        <MotionTableRow
          ref={ref}
          hover
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.16 }}
        >
          <TableCell sx={{ whiteSpace: 'nowrap' }}>
            <Stack direction="row" alignItems="center" spacing={0.5}>
              {hasMultipleAllocations && (
                <IconButton
                  size="small"
                  onClick={() => setExpanded(prev => !prev)}
                  aria-expanded={expanded}
                  aria-label={
                    expanded
                      ? `Recolher alocações de ${actionContext}`
                      : `Expandir ${allocations.length} alocações de ${actionContext}`
                  }
                >
                  {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                </IconButton>
              )}
              <Box>
                <Typography
                  variant="body2"
                  sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}
                >
                  {formatLocalDatetime(payment.paymentDate)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {formatRelativeDatetime(payment.paymentDate)}
                </Typography>
              </Box>
            </Stack>
          </TableCell>
          <TableCell>
            <Stack
              direction="row"
              spacing={0.75}
              alignItems="center"
              flexWrap="wrap"
              useFlexGap
            >
              <Chip
                icon={visualConfig.icon}
                label={visualConfig.label}
                color={visualConfig.color}
                size="small"
                variant="outlined"
              />
              {hasMultipleAllocations && (
                <Chip label={`${allocations.length} contas`} size="small" />
              )}
            </Stack>
          </TableCell>
          <TableCell>
            <Box>
              <Typography fontWeight="medium">{counterpart}</Typography>
              {!hasMultipleAllocations && installmentLabel && (
                <Stack
                  direction="row"
                  spacing={0.75}
                  sx={{ mt: 0.5 }}
                  alignItems="center"
                >
                  <Chip
                    icon={<ReceiptIcon />}
                    label={`Parcela ${installmentLabel}`}
                    size="small"
                    variant="filled"
                    color="primary"
                    sx={{
                      height: 22,
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      '& .MuiChip-icon': { fontSize: 14 },
                    }}
                  />
                </Stack>
              )}
              {hasMultipleAllocations && (
                <Typography variant="caption" color="text.secondary">
                  {allocations.length} parcelas alocadas
                </Typography>
              )}
            </Box>
          </TableCell>
          <TableCell>{getMethodLabel(payment.method)}</TableCell>
          <TableCell align="right">
            <Typography
              fontWeight={600}
              sx={{
                color: visualConfig.textColor,
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
              }}
            >
              {getAmountPrefix(kind)}
              {formattedAmount}
            </Typography>
          </TableCell>
          <TableCell sx={{ maxWidth: 220 }}>
            <Stack spacing={0.5}>
              {payment.reference && (
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <Typography
                    variant="caption"
                    color="text.primary"
                    noWrap
                    title={payment.reference}
                    sx={{ maxWidth: 160 }}
                  >
                    {payment.reference}
                  </Typography>
                  <Tooltip title="Copiar referência">
                    <IconButton
                      size="small"
                      aria-label={`Copiar referência de ${actionContext}`}
                      onClick={() => onCopyReference(payment.reference!)}
                    >
                      <ContentCopyIcon sx={{ fontSize: 15 }} />
                    </IconButton>
                  </Tooltip>
                </Stack>
              )}
              {payment.notes && (
                <Tooltip
                  title={`Observações: ${payment.notes}`}
                  arrow
                  enterTouchDelay={0}
                >
                  <IconButton
                    size="small"
                    aria-label={`Observações de ${actionContext}: ${payment.notes}`}
                    sx={{ width: 'fit-content', p: 0.25 }}
                  >
                    <NotesIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
                  </IconButton>
                </Tooltip>
              )}
              {!payment.reference && !payment.notes && (
                <Typography variant="body2" color="text.secondary">
                  —
                </Typography>
              )}
            </Stack>
          </TableCell>
          <TableCell align="right">
            <Stack direction="row" spacing={0.5} justifyContent="flex-end">
              {accountLink && (
                <Tooltip title="Ver conta">
                  <IconButton
                    size="small"
                    aria-label={`Ver conta de ${actionContext}`}
                    onClick={() => onOpenAccount(accountLink)}
                  >
                    <OpenInNewIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              {canEdit && (
                <Tooltip title="Editar">
                  <IconButton
                    size="small"
                    color="primary"
                    aria-label={`Editar ${visualConfig.label.toLowerCase()} de ${actionContext}`}
                    onClick={() => onEdit(payment)}
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              {canDelete && (
                <Tooltip title="Excluir / estornar">
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`Excluir ${visualConfig.label.toLowerCase()} de ${actionContext}`}
                    onClick={() => onDelete(payment)}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </Stack>
          </TableCell>
        </MotionTableRow>

        {hasMultipleAllocations && (
          <TableRow>
            <TableCell
              colSpan={7}
              sx={{ p: 0, borderBottom: expanded ? 1 : 0 }}
            >
              <Collapse in={expanded} timeout="auto" unmountOnExit>
                <Box sx={{ p: 2, bgcolor: 'background.default' }}>
                  <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
                    Alocações da Movimentação:
                  </Typography>
                  <Stack spacing={1}>
                    {allocations.map(alloc => {
                      const allocIsPayable = Boolean(alloc.payableInstallment);
                      const allocName = getAllocationCounterpartName(alloc);
                      const allocInstLabel =
                        getAllocationInstallmentLabel(alloc);
                      const allocLink = buildAccountDeepLink(alloc);
                      return (
                        <Box
                          key={alloc.id}
                          sx={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 1.5,
                            p: 1.5,
                            bgcolor: 'background.paper',
                            borderRadius: 1,
                            border: 1,
                            borderColor: 'divider',
                          }}
                        >
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={600}>
                              {allocName}
                            </Typography>
                            {allocInstLabel && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                              >
                                Parcela {allocInstLabel}
                              </Typography>
                            )}
                          </Box>
                          <Stack
                            direction="row"
                            spacing={1.5}
                            alignItems="center"
                          >
                            <Typography
                              variant="body2"
                              fontWeight={600}
                              sx={{
                                color: allocIsPayable
                                  ? 'error.main'
                                  : 'success.main',
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {formatCurrency(alloc.amount)}
                            </Typography>
                            {allocLink && (
                              <Button
                                size="small"
                                variant="outlined"
                                endIcon={<OpenInNewIcon fontSize="small" />}
                                onClick={() => onOpenAccount(allocLink)}
                                sx={{ textTransform: 'none' }}
                              >
                                Ver conta
                              </Button>
                            )}
                          </Stack>
                        </Box>
                      );
                    })}
                  </Stack>
                </Box>
              </Collapse>
            </TableCell>
          </TableRow>
        )}
      </>
    );
  }
);

PaymentRow.displayName = 'PaymentRow';

export const PaymentsTable: React.FC<PaymentsTableProps> = ({
  payments,
  isLoading,
  isError,
  hasActiveFilters,
  canEdit,
  canDelete,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  onRetry,
  onClearFilters,
  onEdit,
  onDelete,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const { showNotification } = useUIStore();
  const sentinelRef = useRef<HTMLDivElement>(null);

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

  const handleOpenAccount = (path: string) => navigate(path);
  const handleCopyReference = (reference: string) =>
    copyReferenceToClipboard(reference, showNotification);

  const renderEmptyOrErrorContent = () => {
    if (isError) {
      return (
        <EmptyState
          variant="error"
          title="Erro ao carregar movimentações"
          description="Não foi possível consultar os pagamentos e recebimentos agora. Tente novamente."
          actionLabel="Recarregar"
          onAction={onRetry}
        />
      );
    }

    if (hasActiveFilters) {
      return (
        <EmptyState
          variant="no-results"
          title="Nenhuma movimentação encontrada"
          description="Não há pagamentos ou recebimentos que correspondam aos filtros aplicados."
          actionLabel="Limpar filtros"
          onAction={onClearFilters}
        />
      );
    }

    return (
      <Box>
        <EmptyState
          variant="empty"
          title="Nenhuma movimentação registrada"
          description="As baixas registradas em Contas a Pagar e Contas a Receber aparecerão aqui."
        />
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          justifyContent="center"
          sx={{ pb: 4, mt: -4 }}
        >
          <Button
            variant="outlined"
            onClick={() => navigate('/payables')}
            sx={{ minHeight: 40 }}
          >
            Ir para Contas a Pagar
          </Button>
          <Button
            variant="outlined"
            onClick={() => navigate('/receivables')}
            sx={{ minHeight: 40 }}
          >
            Ir para Contas a Receber
          </Button>
        </Stack>
      </Box>
    );
  };

  const renderTableBody = () => {
    if (isLoading) {
      return <TableSkeleton columns={7} rows={5} />;
    }

    if (isError || payments.length === 0) {
      return (
        <TableRow>
          <TableCell colSpan={7}>{renderEmptyOrErrorContent()}</TableCell>
        </TableRow>
      );
    }

    return (
      <AnimatePresence mode="popLayout">
        {payments.map(payment => (
          <PaymentRow
            key={payment.id}
            payment={payment}
            canEdit={canEdit}
            canDelete={canDelete}
            onEdit={onEdit}
            onDelete={onDelete}
            onOpenAccount={handleOpenAccount}
            onCopyReference={handleCopyReference}
          />
        ))}
      </AnimatePresence>
    );
  };

  const renderSentinel = () => (
    <Box
      ref={sentinelRef}
      sx={{ py: 2, display: 'flex', justifyContent: 'center' }}
    >
      {isFetchingNextPage && <CircularProgress size={28} />}
      {!isLoading && !isError && !hasNextPage && payments.length > 0 && (
        <Typography variant="caption" color="text.secondary">
          Todos os registros foram carregados
        </Typography>
      )}
    </Box>
  );

  if (isMobile) {
    if (isLoading) {
      return (
        <Stack spacing={1.5}>
          {[0, 1, 2, 3].map(item => (
            <Paper key={item} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Skeleton variant="text" width="60%" height={24} />
              <Skeleton variant="text" width="40%" height={28} sx={{ mt: 1 }} />
              <Skeleton variant="text" width="80%" height={18} sx={{ mt: 1 }} />
            </Paper>
          ))}
        </Stack>
      );
    }

    if (isError || payments.length === 0) {
      return (
        <Paper sx={{ borderRadius: 2, p: 2 }}>
          {renderEmptyOrErrorContent()}
        </Paper>
      );
    }

    return (
      <Box>
        <Stack spacing={1.5}>
          {payments.map(payment => (
            <MobilePaymentCard
              key={payment.id}
              payment={payment}
              canEdit={canEdit}
              canDelete={canDelete}
              onEdit={onEdit}
              onDelete={onDelete}
              onOpenAccount={handleOpenAccount}
              onCopyReference={handleCopyReference}
            />
          ))}
        </Stack>
        {renderSentinel()}
      </Box>
    );
  }

  return (
    <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Data / Hora</TableCell>
              <TableCell>Tipo</TableCell>
              <TableCell>Contraparte</TableCell>
              <TableCell>Método</TableCell>
              <TableCell align="right">Valor</TableCell>
              <TableCell>Referência</TableCell>
              <TableCell align="right">Ações</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>{renderTableBody()}</TableBody>
        </Table>
      </TableContainer>
      {renderSentinel()}
    </Paper>
  );
};
