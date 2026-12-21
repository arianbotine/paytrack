import React, { useId, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Typography,
} from '@mui/material';
import CommentIcon from '@mui/icons-material/Comment';
import DeleteIcon from '@mui/icons-material/Delete';
import EditNoteIcon from '@mui/icons-material/EditNote';
import HistoryIcon from '@mui/icons-material/History';
import ListAltIcon from '@mui/icons-material/ListAlt';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PaymentIcon from '@mui/icons-material/Payment';
import { StatusChip } from './StatusChip';
import { formatLocalDate } from '../utils/dateUtils';
import { formatCurrency } from '../utils/currencyUtils';

export interface MobileInstallmentTag {
  tag: {
    id: string;
    name: string;
    color?: string;
  };
}

export interface MobileInstallmentData {
  id: string;
  installmentNumber: number;
  amount: number;
  settledAmount: number;
  dueDate: string;
  status: 'PENDING' | 'PARTIAL' | 'PAID';
  isOverdue?: boolean;
  notes?: string;
  tags?: MobileInstallmentTag[];
  lineItemsCount?: number;
}

export interface MobileInstallmentCardProps {
  accountType: 'payable' | 'receivable';
  installment: MobileInstallmentData;
  totalInstallments: number;
  onPayment?: () => void;
  onEdit?: () => void;
  onViewPayments?: () => void;
  onDelete?: () => void;
}

const MAX_VISIBLE_TAGS = 3;

function getPrimaryActionLabel(
  accountType: 'payable' | 'receivable',
  status: MobileInstallmentData['status']
): string {
  if (accountType === 'receivable') {
    return status === 'PARTIAL' ? 'Receber saldo' : 'Receber';
  }
  return status === 'PARTIAL' ? 'Pagar saldo' : 'Pagar';
}

/**
 * Card vertical responsivo para exibição e operação de uma parcela em telas mobile.
 *
 * Mantém o botão principal rotulado com área tátil mínima de 44px e agrupa ações
 * secundárias e destrutivas em menu overflow para prevenir toques acidentais.
 */
export const MobileInstallmentCard: React.FC<MobileInstallmentCardProps> = ({
  accountType,
  installment,
  totalInstallments,
  onPayment,
  onEdit,
  onViewPayments,
  onDelete,
}) => {
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const menuId = useId();
  const menuOpen = Boolean(menuAnchorEl);

  const isPaid = installment.status === 'PAID';
  const isOverdueOpen = Boolean(installment.isOverdue) && !isPaid;
  const hasSettledAmount = installment.settledAmount > 0;
  const showPartialBreakdown = hasSettledAmount && !isPaid;
  const remainingAmount = Math.max(
    0,
    Math.round((installment.amount - installment.settledAmount) * 100) / 100
  );

  const visibleTags = (installment.tags ?? []).slice(0, MAX_VISIBLE_TAGS);
  const hiddenTagsCount = Math.max(
    0,
    (installment.tags?.length ?? 0) - MAX_VISIBLE_TAGS
  );
  const lineItemsCount = installment.lineItemsCount ?? 0;
  const hasMetadata =
    visibleTags.length > 0 || lineItemsCount > 0 || Boolean(installment.notes);

  const showPaymentAsPrimary = !isPaid && Boolean(onPayment);
  const showHistoryAsPrimary =
    !showPaymentAsPrimary && Boolean(onViewPayments) && hasSettledAmount;
  const showEditAsPrimary =
    !showPaymentAsPrimary && !showHistoryAsPrimary && Boolean(onEdit);

  const showEditInMenu = Boolean(onEdit) && !showEditAsPrimary;
  const showHistoryInMenu =
    Boolean(onViewPayments) && hasSettledAmount && !showHistoryAsPrimary;
  const showDeleteInMenu =
    Boolean(onDelete) &&
    installment.status === 'PENDING' &&
    totalInstallments > 1;
  const hasMenuItems = showEditInMenu || showHistoryInMenu || showDeleteInMenu;
  const hasPrimaryAction =
    showPaymentAsPrimary || showHistoryAsPrimary || showEditAsPrimary;

  const settledLabel = accountType === 'receivable' ? 'Recebido' : 'Pago';
  const primaryActionLabel = getPrimaryActionLabel(
    accountType,
    installment.status
  );

  const handleOpenMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    setMenuAnchorEl(event.currentTarget);
  };

  const handleCloseMenu = () => {
    setMenuAnchorEl(null);
  };

  return (
    <Box
      sx={{
        p: 1.5,
        mb: 1.25,
        '&:last-of-type': { mb: 0 },
        borderRadius: 1.5,
        border: 1,
        borderColor: isOverdueOpen ? 'error.light' : 'divider',
        bgcolor: 'background.paper',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        <Typography variant="body2" fontWeight={600} color="text.primary">
          Parcela {installment.installmentNumber}/{totalInstallments}
        </Typography>
        <StatusChip
          status={installment.status}
          type={accountType}
          isOverdue={Boolean(installment.isOverdue)}
        />
      </Box>

      <Box
        sx={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 1,
          mt: 1,
          flexWrap: 'wrap',
        }}
      >
        <Typography
          variant="subtitle1"
          fontWeight={700}
          color="text.primary"
          sx={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {formatCurrency(installment.amount)}
        </Typography>
        <Typography
          variant="body2"
          fontWeight={isOverdueOpen ? 600 : 400}
          color={isOverdueOpen ? 'error.main' : 'text.secondary'}
          sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
        >
          Venc. {formatLocalDate(installment.dueDate)}
          {isOverdueOpen ? ' • Vencido' : ''}
        </Typography>
      </Box>

      {showPartialBreakdown && (
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
            mt: 0.5,
            flexWrap: 'wrap',
          }}
        >
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {settledLabel}: {formatCurrency(installment.settledAmount)}
          </Typography>
          <Typography
            variant="caption"
            fontWeight={600}
            color="text.primary"
            sx={{ fontVariantNumeric: 'tabular-nums' }}
          >
            Restante: {formatCurrency(remainingAmount)}
          </Typography>
        </Box>
      )}

      {hasMetadata && (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 0.75,
            mt: 1,
          }}
        >
          {(visibleTags.length > 0 || lineItemsCount > 0) && (
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.5,
                flexWrap: 'wrap',
              }}
            >
              {visibleTags.map(({ tag }) => (
                <Chip
                  key={tag.id}
                  label={tag.name}
                  size="small"
                  variant="outlined"
                  sx={{
                    height: 22,
                    fontSize: '0.75rem',
                    borderColor: tag.color || 'divider',
                    color: tag.color || 'text.secondary',
                  }}
                />
              ))}
              {hiddenTagsCount > 0 && (
                <Chip
                  label={`+${hiddenTagsCount}`}
                  size="small"
                  variant="outlined"
                  sx={{ height: 22, fontSize: '0.75rem' }}
                />
              )}
              {lineItemsCount > 0 && (
                <Chip
                  icon={
                    <ListAltIcon sx={{ fontSize: '0.875rem !important' }} />
                  }
                  label={`${lineItemsCount} ${lineItemsCount === 1 ? 'item' : 'itens'}`}
                  size="small"
                  variant="outlined"
                  color="secondary"
                  sx={{ height: 22, fontSize: '0.75rem' }}
                />
              )}
            </Box>
          )}
          {installment.notes && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.5,
                minWidth: 0,
              }}
            >
              <CommentIcon sx={{ fontSize: 14, flexShrink: 0 }} />
              <Box
                component="span"
                sx={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {installment.notes}
              </Box>
            </Typography>
          )}
        </Box>
      )}

      {(hasPrimaryAction || hasMenuItems) && (
        <Box
          sx={{
            mt: 1.5,
            pt: 1.25,
            borderTop: 1,
            borderColor: 'divider',
            display: 'flex',
            alignItems: 'center',
            gap: 1,
          }}
        >
          {showPaymentAsPrimary && onPayment && (
            <Button
              fullWidth
              variant="contained"
              color="primary"
              startIcon={<PaymentIcon />}
              onClick={onPayment}
              sx={{ minHeight: 44, fontWeight: 600 }}
            >
              {primaryActionLabel}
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
              startIcon={<EditNoteIcon />}
              onClick={onEdit}
              sx={{ minHeight: 44, fontWeight: 500 }}
            >
              Editar parcela
            </Button>
          )}

          {hasMenuItems && (
            <>
              <IconButton
                aria-label={`Mais ações da parcela ${installment.installmentNumber}`}
                aria-controls={menuOpen ? menuId : undefined}
                aria-haspopup="menu"
                aria-expanded={menuOpen ? 'true' : undefined}
                onClick={handleOpenMenu}
                sx={{
                  minWidth: 44,
                  minHeight: 44,
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 1.5,
                  flexShrink: 0,
                }}
              >
                <MoreVertIcon fontSize="small" />
              </IconButton>

              <Menu
                id={menuId}
                anchorEl={menuAnchorEl}
                open={menuOpen}
                onClose={handleCloseMenu}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              >
                {showEditInMenu && onEdit && (
                  <MenuItem
                    sx={{ minHeight: 44 }}
                    onClick={() => {
                      handleCloseMenu();
                      onEdit();
                    }}
                  >
                    <ListItemIcon>
                      <EditNoteIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText>Editar parcela</ListItemText>
                  </MenuItem>
                )}

                {showHistoryInMenu && onViewPayments && (
                  <MenuItem
                    sx={{ minHeight: 44 }}
                    onClick={() => {
                      handleCloseMenu();
                      onViewPayments();
                    }}
                  >
                    <ListItemIcon>
                      <HistoryIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText>Ver histórico</ListItemText>
                  </MenuItem>
                )}

                {showDeleteInMenu && (showEditInMenu || showHistoryInMenu) && (
                  <Divider />
                )}

                {showDeleteInMenu && onDelete && (
                  <MenuItem
                    sx={{ minHeight: 44, color: 'error.main' }}
                    onClick={() => {
                      handleCloseMenu();
                      onDelete();
                    }}
                  >
                    <ListItemIcon sx={{ color: 'inherit' }}>
                      <DeleteIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText>Excluir parcela</ListItemText>
                  </MenuItem>
                )}
              </Menu>
            </>
          )}
        </Box>
      )}
    </Box>
  );
};
