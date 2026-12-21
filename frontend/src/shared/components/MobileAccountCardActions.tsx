import React, { useId, useState } from 'react';
import {
  Button,
  CardActions,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import HistoryIcon from '@mui/icons-material/History';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PaymentIcon from '@mui/icons-material/Payment';

export interface MobileAccountCardActionsProps {
  accountType: 'payable' | 'receivable';
  entityName: string;
  accountStatus: 'PENDING' | 'PARTIAL' | 'PAID';
  settledAmount: number;
  totalInstallments: number;
  nextOpenInstallmentNumber?: number | null;
  onPrimaryPayment?: () => void;
  onEdit?: () => void;
  onViewPayments?: () => void;
  onDelete?: () => void;
}

/**
 * Barra de ações mobile do card pai de uma conta a pagar ou a receber.
 *
 * Oferece atalho direto de pagamento/recebimento da próxima parcela em aberto com
 * alvo tátil mínimo de 44px e agrupa edição, histórico e exclusão em menu overflow.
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
  onPrimaryPayment,
  onEdit,
  onViewPayments,
  onDelete,
}) => {
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const menuId = useId();
  const menuOpen = Boolean(menuAnchorEl);

  const verb = accountType === 'receivable' ? 'Receber' : 'Pagar';
  const showPaymentAsPrimary =
    accountStatus !== 'PAID' && Boolean(onPrimaryPayment);
  const showHistoryAsPrimary =
    !showPaymentAsPrimary && Boolean(onViewPayments) && settledAmount > 0;
  const showEditAsPrimary =
    !showPaymentAsPrimary && !showHistoryAsPrimary && Boolean(onEdit);

  const showEditInMenu = Boolean(onEdit) && !showEditAsPrimary;
  const showHistoryInMenu =
    Boolean(onViewPayments) && settledAmount > 0 && !showHistoryAsPrimary;
  const showDeleteInMenu = Boolean(onDelete);
  const hasMenuItems = showEditInMenu || showHistoryInMenu || showDeleteInMenu;
  const hasPrimaryAction =
    showPaymentAsPrimary || showHistoryAsPrimary || showEditAsPrimary;

  if (!hasPrimaryAction && !hasMenuItems) {
    return null;
  }

  const primaryPaymentLabel =
    totalInstallments > 1 && nextOpenInstallmentNumber
      ? `${verb} ${nextOpenInstallmentNumber}ª parcela`
      : verb;

  const handleOpenMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    setMenuAnchorEl(event.currentTarget);
  };

  const handleCloseMenu = () => {
    setMenuAnchorEl(null);
  };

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

      {hasMenuItems && (
        <>
          <IconButton
            aria-label={`Mais ações de ${entityName}`}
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
                  <EditIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText>Editar conta</ListItemText>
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
                <ListItemText>Excluir conta</ListItemText>
              </MenuItem>
            )}
          </Menu>
        </>
      )}
    </CardActions>
  );
};
