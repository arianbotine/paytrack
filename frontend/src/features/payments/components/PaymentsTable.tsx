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
import PayableIcon from '@mui/icons-material/AccountBalance';
import ReceivableIcon from '@mui/icons-material/RequestQuote';
import ExpandMoreIcon from '@mui/icons-material/KeyboardArrowDown';
import ExpandLessIcon from '@mui/icons-material/KeyboardArrowUp';
import ReceiptIcon from '@mui/icons-material/Receipt';
import ReferenceIcon from '@mui/icons-material/ReceiptLong';
import NotesIcon from '@mui/icons-material/Notes';
import { motion, AnimatePresence } from 'framer-motion';
import { TableSkeleton, EmptyState } from '../../../shared/components';
import {
  formatRelativeDatetime,
  formatLocalDatetime,
} from '../../../shared/utils/dateUtils';
import type { Payment } from '../types';
import { formatCurrency } from '../../../shared/utils/currencyUtils';
import { getMethodLabel } from '../types';
import { MobilePaymentCard } from './MobilePaymentCard';

interface PaymentsTableProps {
  payments: Payment[];
  isLoading: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
  onEdit: (payment: Payment) => void;
  onDelete: (payment: Payment) => void;
}

const MotionTableRow = motion.create(TableRow);

const PaymentRow = React.forwardRef<
  HTMLTableRowElement,
  {
    payment: Payment;
    index: number;
    onEdit: (payment: Payment) => void;
    onDelete: (payment: Payment) => void;
  }
>(({ payment, index, onEdit, onDelete }, ref) => {
  const [expanded, setExpanded] = useState(false);
  const hasMultipleAllocations = payment.allocations.length > 1;
  const allocation = payment.allocations[0];
  const isPayable = !!allocation?.payableInstallment;

  return (
    <>
      <MotionTableRow
        ref={ref}
        hover
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, x: -20 }}
        transition={{ delay: index * 0.03, duration: 0.2 }}
      >
        <TableCell>
          {hasMultipleAllocations && (
            <IconButton
              size="small"
              onClick={() => setExpanded(!expanded)}
              sx={{ mr: 1 }}
            >
              {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            </IconButton>
          )}
          <Tooltip title={formatLocalDatetime(payment.paymentDate)}>
            <span>{formatRelativeDatetime(payment.paymentDate)}</span>
          </Tooltip>
        </TableCell>
        <TableCell>
          {isPayable ? (
            <Chip
              icon={<PayableIcon />}
              label="Pagamento"
              color="error"
              size="small"
              variant="outlined"
            />
          ) : (
            <Chip
              icon={<ReceivableIcon />}
              label="Recebimento"
              color="success"
              size="small"
              variant="outlined"
            />
          )}
          {hasMultipleAllocations && (
            <Chip
              label={`${payment.allocations.length} contas`}
              size="small"
              sx={{ ml: 1 }}
            />
          )}
        </TableCell>
        <TableCell>
          <Box>
            <Typography fontWeight="medium">
              {isPayable
                ? allocation?.payableInstallment?.payable?.vendor.name
                : allocation?.receivableInstallment?.receivable?.customer.name}
            </Typography>
            {/* Informação da parcela */}
            {(allocation?.payableInstallment ||
              allocation?.receivableInstallment) && (
              <Stack
                direction="row"
                spacing={1}
                sx={{ mt: 0.5 }}
                alignItems="center"
              >
                <Chip
                  icon={<ReceiptIcon />}
                  label={
                    isPayable
                      ? `${allocation?.payableInstallment?.installmentNumber}/${allocation?.payableInstallment?.totalInstallments || 1}`
                      : `${allocation?.receivableInstallment?.installmentNumber}/${allocation?.receivableInstallment?.totalInstallments || 1}`
                  }
                  size="small"
                  variant="filled"
                  color="primary"
                  sx={{
                    height: 22,
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    bgcolor: 'primary.main',
                    color: 'primary.contrastText',
                    '& .MuiChip-icon': {
                      color: 'primary.contrastText',
                      fontSize: 14,
                    },
                  }}
                />
              </Stack>
            )}
          </Box>
        </TableCell>
        <TableCell>{getMethodLabel(payment.method)}</TableCell>
        <TableCell align="right">
          <Typography
            fontWeight="medium"
            color={isPayable ? 'error.main' : 'success.main'}
          >
            {isPayable ? '-' : '+'} {formatCurrency(payment.amount)}
          </Typography>
        </TableCell>
        <TableCell>
          <Stack direction="row" spacing={1} alignItems="center">
            {payment.reference && (
              <Tooltip title={`Referência: ${payment.reference}`} arrow>
                <ReferenceIcon
                  sx={{
                    fontSize: 18,
                    color: 'primary.main',
                    cursor: 'help',
                  }}
                />
              </Tooltip>
            )}
            {payment.notes && (
              <Tooltip title={`Observações: ${payment.notes}`} arrow>
                <NotesIcon
                  sx={{
                    fontSize: 18,
                    color: 'text.secondary',
                    cursor: 'help',
                  }}
                />
              </Tooltip>
            )}
            {!payment.reference && !payment.notes && (
              <Typography variant="body2" color="text.secondary">
                -
              </Typography>
            )}
          </Stack>
        </TableCell>
        <TableCell align="right">
          <Stack direction="row" spacing={0.5} justifyContent="flex-end">
            <Tooltip title="Editar">
              <IconButton
                size="small"
                color="primary"
                onClick={() => onEdit(payment)}
              >
                <EditIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Excluir">
              <IconButton
                size="small"
                color="error"
                onClick={() => onDelete(payment)}
              >
                <DeleteIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </TableCell>
      </MotionTableRow>

      {hasMultipleAllocations && (
        <TableRow>
          <TableCell colSpan={7} sx={{ p: 0, borderBottom: expanded ? 1 : 0 }}>
            <Collapse in={expanded} timeout="auto" unmountOnExit>
              <Box sx={{ p: 2, bgcolor: 'background.default' }}>
                <Typography variant="subtitle2" sx={{ mb: 2 }}>
                  Alocações do Pagamento:
                </Typography>
                <Stack spacing={1}>
                  {payment.allocations.map(alloc => {
                    const allocIsPayable = !!alloc.payableInstallment;
                    return (
                      <Box
                        key={alloc.id}
                        sx={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          p: 1.5,
                          bgcolor: 'background.paper',
                          borderRadius: 1,
                          border: 1,
                          borderColor: 'divider',
                        }}
                      >
                        <Box>
                          <Typography variant="body2" fontWeight={600}>
                            {allocIsPayable
                              ? alloc.payableInstallment?.payable?.vendor.name
                              : alloc.receivableInstallment?.receivable
                                  ?.customer.name}
                          </Typography>
                          {/* Informação da parcela nas alocações */}
                          <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
                            <Chip
                              icon={<ReceiptIcon />}
                              label={
                                allocIsPayable
                                  ? `${alloc.payableInstallment?.installmentNumber}/${alloc.payableInstallment?.totalInstallments || 1}`
                                  : `${alloc.receivableInstallment?.installmentNumber}/${alloc.receivableInstallment?.totalInstallments || 1}`
                              }
                              size="small"
                              variant="filled"
                              color="primary"
                              sx={{
                                height: 20,
                                fontSize: '0.65rem',
                                fontWeight: 600,
                                bgcolor: 'primary.main',
                                color: 'primary.contrastText',
                                '& .MuiChip-icon': {
                                  color: 'primary.contrastText',
                                  fontSize: 12,
                                },
                              }}
                            />
                          </Stack>
                        </Box>
                        <Typography
                          variant="body2"
                          fontWeight={600}
                          color={allocIsPayable ? 'error.main' : 'success.main'}
                        >
                          {formatCurrency(alloc.amount)}
                        </Typography>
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
});

PaymentRow.displayName = 'PaymentRow';

export const PaymentsTable: React.FC<PaymentsTableProps> = ({
  payments,
  isLoading,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  onEdit,
  onDelete,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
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

  const renderTableBody = () => {
    if (isLoading) {
      return <TableSkeleton columns={7} rows={5} />;
    }

    if (payments.length === 0) {
      return (
        <TableRow>
          <TableCell colSpan={7}>
            <EmptyState
              variant="empty"
              title="Nenhum pagamento"
              description="Registre seu primeiro pagamento ou recebimento"
            />
          </TableCell>
        </TableRow>
      );
    }

    return (
      <AnimatePresence mode="popLayout">
        {payments.map((payment, index) => (
          <PaymentRow
            key={payment.id}
            payment={payment}
            index={index}
            onEdit={onEdit}
            onDelete={onDelete}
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
      {!isLoading && !hasNextPage && payments.length > 0 && (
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

    if (payments.length === 0) {
      return (
        <Paper sx={{ borderRadius: 2, p: 2 }}>
          <EmptyState
            variant="empty"
            title="Nenhum pagamento"
            description="Registre seu primeiro pagamento ou recebimento"
          />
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
              onEdit={onEdit}
              onDelete={onDelete}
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
              <TableCell>Data</TableCell>
              <TableCell>Tipo</TableCell>
              <TableCell>Descrição</TableCell>
              <TableCell>Método</TableCell>
              <TableCell align="right">Valor</TableCell>
              <TableCell>Detalhes</TableCell>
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
