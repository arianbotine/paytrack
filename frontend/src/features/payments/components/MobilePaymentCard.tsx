import React, { useState } from 'react';
import {
  Box,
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
  Typography,
  Button,
} from '@mui/material';
import PayableIcon from '@mui/icons-material/AccountBalance';
import ReceivableIcon from '@mui/icons-material/RequestQuote';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import ReceiptIcon from '@mui/icons-material/Receipt';
import ReferenceIcon from '@mui/icons-material/ReceiptLong';
import NotesIcon from '@mui/icons-material/Notes';
import ExpandMoreIcon from '@mui/icons-material/KeyboardArrowDown';
import ExpandLessIcon from '@mui/icons-material/KeyboardArrowUp';
import {
  formatLocalDatetime,
  formatRelativeDatetime,
} from '../../../shared/utils/dateUtils';
import { formatCurrency } from '../../../shared/utils/currencyUtils';
import { getMethodLabel } from '../types';
import type { Payment } from '../types';

interface MobilePaymentCardProps {
  payment: Payment;
  onEdit: (payment: Payment) => void;
  onDelete: (payment: Payment) => void;
}

export const MobilePaymentCard: React.FC<MobilePaymentCardProps> = ({
  payment,
  onEdit,
  onDelete,
}) => {
  const [menuAnchorEl, setMenuAnchorEl] = useState<null | HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);

  const hasMultipleAllocations = payment.allocations.length > 1;
  const allocation = payment.allocations[0];
  const isPayable = !!allocation?.payableInstallment;

  const entityName = isPayable
    ? allocation?.payableInstallment?.payable?.vendor.name
    : allocation?.receivableInstallment?.receivable?.customer.name;

  const installmentLabel = isPayable
    ? `${allocation?.payableInstallment?.installmentNumber}/${allocation?.payableInstallment?.totalInstallments || 1}`
    : `${allocation?.receivableInstallment?.installmentNumber}/${allocation?.receivableInstallment?.totalInstallments || 1}`;

  const handleOpenMenu = (event: React.MouseEvent<HTMLElement>) => {
    setMenuAnchorEl(event.currentTarget);
  };

  const handleCloseMenu = () => {
    setMenuAnchorEl(null);
  };

  const handleEdit = () => {
    handleCloseMenu();
    onEdit(payment);
  };

  const handleDelete = () => {
    handleCloseMenu();
    onDelete(payment);
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Stack spacing={1.25}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 1,
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="subtitle1" fontWeight={600} noWrap>
                {entityName || 'Sem identificação'}
              </Typography>
              <Stack
                direction="row"
                spacing={0.75}
                alignItems="center"
                flexWrap="wrap"
                useFlexGap
                sx={{ mt: 0.5 }}
              >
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
                {(allocation?.payableInstallment ||
                  allocation?.receivableInstallment) && (
                  <Chip
                    icon={<ReceiptIcon />}
                    label={
                      hasMultipleAllocations
                        ? `${payment.allocations.length} contas`
                        : installmentLabel
                    }
                    size="small"
                    color="primary"
                    sx={{
                      height: 24,
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      bgcolor: 'primary.main',
                      color: 'primary.contrastText',
                      '& .MuiChip-icon': {
                        color: 'primary.contrastText',
                        fontSize: 14,
                      },
                    }}
                  />
                )}
              </Stack>
            </Box>

            <IconButton
              aria-label="Mais ações"
              onClick={handleOpenMenu}
              edge="end"
              sx={{ minWidth: 44, minHeight: 44, mt: -0.5, mr: -0.5 }}
            >
              <MoreVertIcon />
            </IconButton>
          </Box>

          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: 1,
              flexWrap: 'wrap',
            }}
          >
            <Typography
              variant="h6"
              fontWeight={700}
              color={isPayable ? 'error.main' : 'success.main'}
              sx={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {isPayable ? '-' : '+'} {formatCurrency(payment.amount)}
            </Typography>
            <Chip
              label={getMethodLabel(payment.method)}
              size="small"
              variant="outlined"
            />
          </Box>

          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            spacing={1}
            flexWrap="wrap"
            useFlexGap
          >
            <Typography variant="caption" color="text.secondary">
              {formatLocalDatetime(payment.paymentDate)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {formatRelativeDatetime(payment.paymentDate)}
            </Typography>
          </Stack>

          {(payment.reference || payment.notes) && (
            <>
              <Divider />
              <Stack spacing={0.75}>
                {payment.reference && (
                  <Stack direction="row" spacing={0.75} alignItems="flex-start">
                    <ReferenceIcon
                      sx={{ fontSize: 16, color: 'primary.main', mt: 0.25 }}
                    />
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ wordBreak: 'break-word' }}
                    >
                      Ref.: {payment.reference}
                    </Typography>
                  </Stack>
                )}
                {payment.notes && (
                  <Stack direction="row" spacing={0.75} alignItems="flex-start">
                    <NotesIcon
                      sx={{ fontSize: 16, color: 'text.secondary', mt: 0.25 }}
                    />
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ wordBreak: 'break-word' }}
                    >
                      {payment.notes}
                    </Typography>
                  </Stack>
                )}
              </Stack>
            </>
          )}

          {hasMultipleAllocations && (
            <Box>
              <Button
                size="small"
                variant="text"
                onClick={() => setExpanded(prev => !prev)}
                endIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                sx={{ minHeight: 40, px: 1 }}
              >
                {expanded
                  ? 'Ocultar alocações'
                  : `Ver ${payment.allocations.length} alocações`}
              </Button>
              <Collapse in={expanded} timeout="auto" unmountOnExit>
                <Stack spacing={1} sx={{ mt: 1 }}>
                  {payment.allocations.map(alloc => {
                    const allocIsPayable = !!alloc.payableInstallment;
                    const allocEntityName = allocIsPayable
                      ? alloc.payableInstallment?.payable?.vendor.name
                      : alloc.receivableInstallment?.receivable?.customer.name;
                    const allocInstallmentLabel = allocIsPayable
                      ? `${alloc.payableInstallment?.installmentNumber}/${alloc.payableInstallment?.totalInstallments || 1}`
                      : `${alloc.receivableInstallment?.installmentNumber}/${alloc.receivableInstallment?.totalInstallments || 1}`;

                    return (
                      <Box
                        key={alloc.id}
                        sx={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 1,
                          p: 1,
                          bgcolor: 'background.default',
                          borderRadius: 1,
                          border: 1,
                          borderColor: 'divider',
                        }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" fontWeight={600} noWrap>
                            {allocEntityName}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Parcela {allocInstallmentLabel}
                          </Typography>
                        </Box>
                        <Typography
                          variant="body2"
                          fontWeight={600}
                          color={allocIsPayable ? 'error.main' : 'success.main'}
                          sx={{
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                          }}
                        >
                          {formatCurrency(alloc.amount)}
                        </Typography>
                      </Box>
                    );
                  })}
                </Stack>
              </Collapse>
            </Box>
          )}
        </Stack>
      </CardContent>

      <Menu
        anchorEl={menuAnchorEl}
        open={Boolean(menuAnchorEl)}
        onClose={handleCloseMenu}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      >
        <MenuItem onClick={handleEdit} sx={{ minHeight: 44 }}>
          <ListItemIcon>
            <EditIcon fontSize="small" color="primary" />
          </ListItemIcon>
          <ListItemText>Editar</ListItemText>
        </MenuItem>
        <MenuItem
          onClick={handleDelete}
          sx={{ minHeight: 44, color: 'error.main' }}
        >
          <ListItemIcon>
            <DeleteIcon fontSize="small" color="error" />
          </ListItemIcon>
          <ListItemText>Excluir</ListItemText>
        </MenuItem>
      </Menu>
    </Card>
  );
};
