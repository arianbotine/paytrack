import { useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import ExpandLessIcon from '@mui/icons-material/KeyboardArrowUp';
import ExpandMoreIcon from '@mui/icons-material/KeyboardArrowDown';
import HistoryIcon from '@mui/icons-material/History';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PaymentIcon from '@mui/icons-material/Payment';
import { StatusChip } from './StatusChip';
import { formatCurrency } from '../utils/currencyUtils';
import { formatLocalDate } from '../utils/dateUtils';
import { getAccessibleTextColor } from '../utils/entityColors';
import {
  formatRecurrenceHorizonLabel,
  RECURRENCE_FREQUENCY_LABELS,
  type AccountRecurrenceSummary,
} from '../utils/recurrenceUtils';
import type {
  TableAccountInstallment,
  TableAccountRecord,
} from './AccountsTable';

export interface RecurrenceGroupProps<
  TAccount extends TableAccountRecord<TInstallment>,
  TInstallment extends TableAccountInstallment,
> {
  mode: 'payable' | 'receivable';
  recurrence: AccountRecurrenceSummary;
  accounts: TAccount[];
  representative: TAccount;
  nextOpenAccount: TAccount | null;
  paidInView: number;
  pendingInView: number;
  desktopColumnCount: number;
  showBatchColumn: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  getCounterpartyName: (account: TAccount) => string;
  getAccountSettledAmount: (account: TAccount) => number;
  canEdit: boolean;
  canDelete: boolean;
  canRegisterPayment: boolean;
  onPayment: (item: TAccount | TAccount['installments'][number]) => void;
  onViewPayments?: (account: TAccount) => void;
  onEdit: (account: TAccount) => void;
  onDelete: (account: TAccount) => void;
  onCancelRecurrence?: (
    recurrence: AccountRecurrenceSummary,
    counterpartyName: string
  ) => void;
  onDeleteRecurrence?: (
    recurrence: AccountRecurrenceSummary,
    counterpartyName: string
  ) => void;
}

export function RecurrenceDesktopGroupRow<
  TAccount extends TableAccountRecord<TInstallment>,
  TInstallment extends TableAccountInstallment,
>({
  mode,
  recurrence,
  accounts,
  representative,
  nextOpenAccount,
  paidInView,
  desktopColumnCount,
  showBatchColumn,
  isExpanded,
  onToggleExpand,
  getCounterpartyName,
  getAccountSettledAmount,
  canEdit,
  canDelete,
  canRegisterPayment,
  onPayment,
  onViewPayments,
  onEdit,
  onDelete,
  onCancelRecurrence,
  onDeleteRecurrence,
}: Readonly<RecurrenceGroupProps<TAccount, TInstallment>>) {
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);

  const counterpartyName = getCounterpartyName(representative);
  const frequencyLabel = RECURRENCE_FREQUENCY_LABELS[recurrence.frequency];
  const horizonLabel = formatRecurrenceHorizonLabel(recurrence);
  const isCancelled = recurrence.status === 'CANCELLED';
  const totalSeriesCount =
    recurrence.stats?.totalGeneratedCount ?? recurrence.generatedCount;
  const paidSeriesCount = recurrence.stats?.paidCount ?? paidInView;
  const actionVerb = mode === 'receivable' ? 'Receber' : 'Pagar';
  const settledWord = mode === 'receivable' ? 'recebidas' : 'pagas';
  const nextDue =
    nextOpenAccount?.nextUnpaidDueDate ??
    nextOpenAccount?.installments[0]?.dueDate ??
    representative.installments[0]?.dueDate ??
    null;
  const hasOverdueInGroup = accounts.some(
    acc => acc.status !== 'PAID' && acc.installments.some(inst => inst.isOverdue)
  );

  const hasSeriesActions =
    (canEdit && !isCancelled && Boolean(onCancelRecurrence)) ||
    (canDelete && Boolean(onDeleteRecurrence));

  return (
    <>
      <TableRow
        hover
        sx={theme => ({
          bgcolor: isExpanded
            ? alpha(theme.palette.primary.main, 0.04)
            : undefined,
        })}
      >
        {showBatchColumn && <TableCell padding="checkbox" />}
        <TableCell>
          <IconButton
            size="small"
            onClick={onToggleExpand}
            aria-label={
              isExpanded
                ? `Recolher contas recorrentes de ${counterpartyName}`
                : `Expandir contas recorrentes de ${counterpartyName}`
            }
            aria-expanded={isExpanded}
          >
            {isExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          </IconButton>
        </TableCell>

        <TableCell>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                flexWrap: 'wrap',
              }}
            >
              <Typography fontWeight={600} fontSize="0.9rem">
                {counterpartyName}
              </Typography>
              <Chip
                icon={<EventRepeatIcon sx={{ fontSize: '0.85rem !important' }} />}
                label={`Recorrente · ${frequencyLabel}`}
                size="small"
                color={isCancelled ? 'default' : 'primary'}
                variant={isCancelled ? 'outlined' : 'filled'}
                sx={{
                  height: 22,
                  fontSize: '0.7rem',
                  fontWeight: 600,
                }}
              />
              {isCancelled && (
                <Chip
                  label="Cancelada"
                  size="small"
                  variant="outlined"
                  sx={{
                    height: 20,
                    fontSize: '0.68rem',
                    color: 'text.secondary',
                  }}
                />
              )}
            </Box>

            <Box
              sx={{
                display: 'flex',
                gap: 0.5,
                flexWrap: 'wrap',
                alignItems: 'center',
              }}
            >
              {representative.category && (
                <Chip
                  label={representative.category.name}
                  size="small"
                  sx={{
                    bgcolor: representative.category.color || '#6B7280',
                    color: getAccessibleTextColor(
                      representative.category.color || '#6B7280'
                    ),
                    fontWeight: 600,
                    fontSize: '0.7rem',
                    height: 20,
                  }}
                />
              )}
              {representative.tags?.slice(0, 3).map(({ tag }) => (
                <Chip
                  key={tag.id}
                  label={tag.name}
                  size="small"
                  sx={{
                    bgcolor: tag.color || '#3B82F6',
                    color: getAccessibleTextColor(tag.color || '#3B82F6'),
                    fontSize: '0.68rem',
                    height: 20,
                  }}
                />
              ))}
              <Typography variant="caption" color="text.secondary">
                {accounts.length === totalSeriesCount
                  ? `${paidSeriesCount}/${totalSeriesCount} ${settledWord}`
                  : `${accounts.length} no recorte · ${paidSeriesCount}/${totalSeriesCount} ${settledWord}`}
                {horizonLabel ? ` · ${horizonLabel}` : ''}
              </Typography>
            </Box>
          </Box>
        </TableCell>

        <TableCell align="right">
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
            }}
          >
            <Typography
              fontWeight="medium"
              sx={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {formatCurrency(representative.amount)}
            </Typography>
            <Typography
              variant="caption"
              sx={{ color: 'text.secondary', fontWeight: 500 }}
            >
              por ocorrência (1x)
            </Typography>
          </Box>
        </TableCell>

        <TableCell>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography
              variant="body2"
              sx={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {nextDue ? formatLocalDate(nextDue) : '-'}
            </Typography>
            {hasOverdueInGroup && (
              <Chip
                label="Vencido"
                size="small"
                color="error"
                sx={{ height: 20, fontSize: '0.65rem', fontWeight: 600 }}
              />
            )}
          </Box>
        </TableCell>

        <TableCell>
          <StatusChip
            status={nextOpenAccount ? nextOpenAccount.status : 'PAID'}
            type={mode}
          />
        </TableCell>

        <TableCell align="right">
          <Box
            sx={{
              display: 'flex',
              gap: 0.5,
              justifyContent: 'flex-end',
              alignItems: 'center',
            }}
          >
            {canRegisterPayment && nextOpenAccount && (
              <Tooltip
                title={`${actionVerb} próxima ocorrência (${nextDue ? formatLocalDate(nextDue) : ''})`}
              >
                <IconButton
                  size="small"
                  color="success"
                  aria-label={`${actionVerb} próxima ocorrência de ${counterpartyName}`}
                  onClick={() => onPayment(nextOpenAccount)}
                >
                  <PaymentIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}

            {hasSeriesActions && (
              <>
                <Tooltip title="Ações da recorrência">
                  <IconButton
                    size="small"
                    aria-label={`Ações da recorrência de ${counterpartyName}`}
                    onClick={e => setMenuAnchorEl(e.currentTarget)}
                  >
                    <MoreVertIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Menu
                  anchorEl={menuAnchorEl}
                  open={Boolean(menuAnchorEl)}
                  onClose={() => setMenuAnchorEl(null)}
                >
                  {canEdit && !isCancelled && onCancelRecurrence && (
                    <MenuItem
                      onClick={() => {
                        setMenuAnchorEl(null);
                        onCancelRecurrence(recurrence, counterpartyName);
                      }}
                    >
                      <ListItemIcon>
                        <CancelOutlinedIcon fontSize="small" color="warning" />
                      </ListItemIcon>
                      <ListItemText primary="Cancelar recorrência" />
                    </MenuItem>
                  )}
                  {canDelete && onDeleteRecurrence && (
                    <MenuItem
                      onClick={() => {
                        setMenuAnchorEl(null);
                        onDeleteRecurrence(recurrence, counterpartyName);
                      }}
                    >
                      <ListItemIcon>
                        <DeleteIcon fontSize="small" color="error" />
                      </ListItemIcon>
                      <ListItemText primary="Excluir série recorrente" />
                    </MenuItem>
                  )}
                </Menu>
              </>
            )}
          </Box>
        </TableCell>
      </TableRow>

      <TableRow>
        <TableCell
          colSpan={desktopColumnCount}
          sx={{ py: 0, borderBottom: isExpanded ? undefined : 0 }}
        >
          <Collapse in={isExpanded} timeout="auto" unmountOnExit>
            <Box
              sx={theme => ({
                my: 1.25,
                mx: 1,
                p: 1.5,
                borderRadius: 2,
                border: 1,
                borderColor: 'divider',
                bgcolor: alpha(theme.palette.action.hover, 0.35),
              })}
            >
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                justifyContent="space-between"
                sx={{ mb: 1.25 }}
              >
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                  <EventRepeatIcon
                    sx={{ fontSize: 18, color: 'primary.main' }}
                  />
                  <Typography variant="subtitle2" fontWeight={600}>
                    Série {isCancelled ? 'Cancelada' : 'Ativa'} ·{' '}
                    {frequencyLabel} (dia {recurrence.anchorDay})
                  </Typography>
                  {horizonLabel && (
                    <Typography variant="caption" color="text.secondary">
                      · {horizonLabel}
                    </Typography>
                  )}
                </Stack>

                <Stack direction="row" spacing={1}>
                  {canEdit && !isCancelled && onCancelRecurrence && (
                    <Button
                      size="small"
                      variant="outlined"
                      color="warning"
                      startIcon={<CancelOutlinedIcon fontSize="small" />}
                      onClick={() =>
                        onCancelRecurrence(recurrence, counterpartyName)
                      }
                      sx={{ textTransform: 'none' }}
                    >
                      Cancelar recorrência
                    </Button>
                  )}
                  {canDelete && onDeleteRecurrence && (
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      startIcon={<DeleteIcon fontSize="small" />}
                      onClick={() =>
                        onDeleteRecurrence(recurrence, counterpartyName)
                      }
                      sx={{ textTransform: 'none' }}
                    >
                      Excluir série
                    </Button>
                  )}
                </Stack>
              </Stack>

              <Table size="small" aria-label={`Ocorrências recorrentes de ${counterpartyName}`}>
                <TableHead>
                  <TableRow>
                    <TableCell>Ocorrência</TableCell>
                    <TableCell>Vencimento</TableCell>
                    <TableCell align="right">Valor</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Ações</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {accounts.map(account => {
                    const inst = account.installments[0];
                    const settled = getAccountSettledAmount(account);
                    const dueDate =
                      inst?.dueDate ?? account.nextUnpaidDueDate ?? '';
                    const occurrenceLabel = account.recurrenceOccurrenceIndex
                      ? `#${account.recurrenceOccurrenceIndex}`
                      : '1x';

                    return (
                      <TableRow key={account.id} hover>
                        <TableCell>
                          <Typography
                            variant="body2"
                            fontWeight={600}
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {occurrenceLabel}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography
                            variant="body2"
                            color={inst?.isOverdue ? 'error.main' : 'text.primary'}
                            fontWeight={inst?.isOverdue ? 600 : 400}
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {dueDate ? formatLocalDate(dueDate) : '—'}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography
                            variant="body2"
                            fontWeight={600}
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {formatCurrency(account.amount)}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <StatusChip status={account.status} type={mode} />
                        </TableCell>
                        <TableCell align="right">
                          <Stack
                            direction="row"
                            spacing={0.25}
                            justifyContent="flex-end"
                          >
                            {canRegisterPayment && account.status !== 'PAID' && (
                              <Tooltip title={actionVerb}>
                                <IconButton
                                  size="small"
                                  color="success"
                                  aria-label={`${actionVerb} ocorrência ${occurrenceLabel} de ${counterpartyName}`}
                                  onClick={() => onPayment(inst ?? account)}
                                >
                                  <PaymentIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                            {onViewPayments && settled > 0 && (
                              <Tooltip title="Ver histórico">
                                <IconButton
                                  size="small"
                                  aria-label={`Ver histórico da ocorrência ${occurrenceLabel}`}
                                  onClick={() => onViewPayments(account)}
                                >
                                  <HistoryIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                            {canEdit && (
                              <Tooltip title="Editar ocorrência">
                                <IconButton
                                  size="small"
                                  aria-label={`Editar ocorrência ${occurrenceLabel}`}
                                  onClick={() => onEdit(account)}
                                >
                                  <EditIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                            {canDelete && (
                              <Tooltip title="Excluir ocorrência">
                                <IconButton
                                  size="small"
                                  color="error"
                                  aria-label={`Excluir ocorrência ${occurrenceLabel}`}
                                  onClick={() => onDelete(account)}
                                >
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          </Stack>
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
    </>
  );
}

export function RecurrenceMobileGroupCard<
  TAccount extends TableAccountRecord<TInstallment>,
  TInstallment extends TableAccountInstallment,
>({
  mode,
  recurrence,
  accounts,
  representative,
  nextOpenAccount,
  paidInView,
  getCounterpartyName,
  getAccountSettledAmount,
  canEdit,
  canDelete,
  canRegisterPayment,
  onPayment,
  onViewPayments,
  onEdit,
  onDelete,
  onCancelRecurrence,
  onDeleteRecurrence,
}: Readonly<
  Omit<
    RecurrenceGroupProps<TAccount, TInstallment>,
    'desktopColumnCount' | 'showBatchColumn' | 'isExpanded' | 'onToggleExpand'
  >
>) {
  const counterpartyName = getCounterpartyName(representative);
  const frequencyLabel = RECURRENCE_FREQUENCY_LABELS[recurrence.frequency];
  const horizonLabel = formatRecurrenceHorizonLabel(recurrence);
  const isCancelled = recurrence.status === 'CANCELLED';
  const totalSeriesCount =
    recurrence.stats?.totalGeneratedCount ?? recurrence.generatedCount;
  const paidSeriesCount = recurrence.stats?.paidCount ?? paidInView;
  const actionVerb = mode === 'receivable' ? 'Receber' : 'Pagar';
  const settledWord = mode === 'receivable' ? 'recebidas' : 'pagas';
  const nextDue =
    nextOpenAccount?.nextUnpaidDueDate ??
    nextOpenAccount?.installments[0]?.dueDate ??
    representative.installments[0]?.dueDate ??
    null;

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent sx={{ pb: 1.5 }}>
        <Stack spacing={1}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="flex-start"
            spacing={1}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography fontWeight={600} noWrap>
                {counterpartyName}
              </Typography>
              <Stack
                direction="row"
                spacing={0.5}
                flexWrap="wrap"
                useFlexGap
                sx={{ mt: 0.5 }}
              >
                <Chip
                  icon={
                    <EventRepeatIcon sx={{ fontSize: '0.8rem !important' }} />
                  }
                  label={`Recorrente · ${frequencyLabel}`}
                  size="small"
                  color={isCancelled ? 'default' : 'primary'}
                  variant={isCancelled ? 'outlined' : 'filled'}
                  sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600 }}
                />
                {isCancelled && (
                  <Chip
                    label="Cancelada"
                    size="small"
                    variant="outlined"
                    sx={{ height: 22, fontSize: '0.68rem' }}
                  />
                )}
              </Stack>
            </Box>

            <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
              <Typography
                fontWeight={700}
                sx={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formatCurrency(representative.amount)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {paidSeriesCount}/{totalSeriesCount} {settledWord}
              </Typography>
            </Box>
          </Stack>

          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
          >
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {nextDue ? `Próx. venc.: ${formatLocalDate(nextDue)}` : horizonLabel}
            </Typography>
            <StatusChip
              status={nextOpenAccount ? nextOpenAccount.status : 'PAID'}
              type={mode}
            />
          </Stack>
        </Stack>
      </CardContent>

      <Accordion disableGutters elevation={0} sx={{ '&:before': { display: 'none' } }}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="caption" fontWeight={600} color="primary">
            Ver {accounts.length}{' '}
            {accounts.length === 1 ? 'ocorrência' : 'ocorrências'} e ações
          </Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 0 }}>
          <Stack spacing={1}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {canEdit && !isCancelled && onCancelRecurrence && (
                <Button
                  size="small"
                  variant="outlined"
                  color="warning"
                  startIcon={<CancelOutlinedIcon fontSize="small" />}
                  onClick={() =>
                    onCancelRecurrence(recurrence, counterpartyName)
                  }
                  sx={{ textTransform: 'none' }}
                >
                  Cancelar recorrência
                </Button>
              )}
              {canDelete && onDeleteRecurrence && (
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  startIcon={<DeleteIcon fontSize="small" />}
                  onClick={() =>
                    onDeleteRecurrence(recurrence, counterpartyName)
                  }
                  sx={{ textTransform: 'none' }}
                >
                  Excluir série
                </Button>
              )}
            </Stack>

            <Divider />

            {accounts.map(account => {
              const inst = account.installments[0];
              const settled = getAccountSettledAmount(account);
              const dueDate =
                inst?.dueDate ?? account.nextUnpaidDueDate ?? '';
              const occ = account.recurrenceOccurrenceIndex
                ? `#${account.recurrenceOccurrenceIndex}`
                : '1x';

              return (
                <Stack
                  key={account.id}
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  spacing={1}
                  sx={{
                    py: 0.75,
                    borderBottom: 1,
                    borderColor: 'divider',
                    '&:last-of-type': { borderBottom: 0 },
                  }}
                >
                  <Box>
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      sx={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {occ} · {dueDate ? formatLocalDate(dueDate) : '—'}
                    </Typography>
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <Typography
                        variant="caption"
                        sx={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatCurrency(account.amount)}
                      </Typography>
                      <StatusChip status={account.status} type={mode} />
                    </Stack>
                  </Box>

                  <Stack direction="row" spacing={0.25}>
                    {canRegisterPayment && account.status !== 'PAID' && (
                      <IconButton
                        size="small"
                        color="success"
                        aria-label={`${actionVerb} ocorrência ${occ}`}
                        onClick={() => onPayment(inst ?? account)}
                      >
                        <PaymentIcon fontSize="small" />
                      </IconButton>
                    )}
                    {onViewPayments && settled > 0 && (
                      <IconButton
                        size="small"
                        aria-label={`Ver histórico da ocorrência ${occ}`}
                        onClick={() => onViewPayments(account)}
                      >
                        <HistoryIcon fontSize="small" />
                      </IconButton>
                    )}
                    {canEdit && (
                      <IconButton
                        size="small"
                        aria-label={`Editar ocorrência ${occ}`}
                        onClick={() => onEdit(account)}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                    )}
                    {canDelete && (
                      <IconButton
                        size="small"
                        color="error"
                        aria-label={`Excluir ocorrência ${occ}`}
                        onClick={() => onDelete(account)}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Stack>
                </Stack>
              );
            })}
          </Stack>
        </AccordionDetails>
      </Accordion>
    </Card>
  );
}
