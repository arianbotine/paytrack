import React, { useState } from 'react';
import {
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
  Typography,
} from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import ReceiptIcon from '@mui/icons-material/Receipt';
import ReferenceIcon from '@mui/icons-material/ReceiptLong';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import NotesIcon from '@mui/icons-material/Notes';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ExpandMoreIcon from '@mui/icons-material/KeyboardArrowDown';
import ExpandLessIcon from '@mui/icons-material/KeyboardArrowUp';
import {
  formatLocalDatetime,
  formatRelativeDatetime,
} from '../../../shared/utils/dateUtils';
import { formatCurrency } from '../../../shared/utils/currencyUtils';
import { getMethodLabel, type Payment } from '../types';
import {
  PAYMENT_VISUAL_CONFIG,
  buildAccountDeepLink,
  getAllocationCounterpartName,
  getAllocationInstallmentLabel,
  resolvePaymentVisualKind,
} from '../utils/paymentVisuals';

interface MobilePaymentCardProps {
  payment: Payment;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (payment: Payment) => void;
  onDelete: (payment: Payment) => void;
  onOpenAccount: (path: string) => void;
  onCopyReference: (reference: string) => void;
}

export const MobilePaymentCard: React.FC<MobilePaymentCardProps> = ({
  payment,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onOpenAccount,
  onCopyReference,
}) => {
  const [menuAnchorEl, setMenuAnchorEl] = useState<null | HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);

  const allocations = payment.allocations ?? [];
  const hasMultipleAllocations = allocations.length > 1;
  const allocation = allocations[0];
  const kind = resolvePaymentVisualKind(payment);
  const visualConfig = PAYMENT_VISUAL_CONFIG[kind];
  const entityName = getAllocationCounterpartName(allocation);
  const installmentLabel = getAllocationInstallmentLabel(allocation);
  const accountLink = hasMultipleAllocations
    ? null
    : buildAccountDeepLink(allocation);
  const hasMenuActions = Boolean(accountLink || canEdit || canDelete);
  const actionContext = `${entityName}, ${formatCurrency(payment.amount)}`;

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

  const handleOpenAccount = () => {
    handleCloseMenu();
    if (accountLink) {
      onOpenAccount(accountLink);
    }
  };

  const amountPrefix =
    kind === 'payable' ? '- ' : kind === 'receivable' ? '+ ' : '';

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
                {entityName}
              </Typography>
              <Stack
                direction="row"
                spacing={0.75}
                alignItems="center"
                flexWrap="wrap"
                useFlexGap
                sx={{ mt: 0.5 }}
              >
                <Chip
                  icon={visualConfig.icon}
                  label={visualConfig.label}
                  color={visualConfig.color}
                  size="small"
                  variant="outlined"
                />
                {(hasMultipleAllocations || installmentLabel) && (
                  <Chip
                    icon={<ReceiptIcon />}
                    label={
                      hasMultipleAllocations
                        ? `${allocations.length} contas`
                        : installmentLabel
                    }
                    size="small"
                    color="primary"
                    sx={{
                      height: 24,
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      '& .MuiChip-icon': { fontSize: 14 },
                    }}
                  />
                )}
              </Stack>
            </Box>

            {hasMenuActions && (
              <IconButton
                aria-label={`Mais ações para ${actionContext}`}
                onClick={handleOpenMenu}
                edge="end"
                sx={{ minWidth: 44, minHeight: 44, mt: -0.5, mr: -0.5 }}
              >
                <MoreVertIcon />
              </IconButton>
            )}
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
              sx={{
                color: visualConfig.textColor,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {amountPrefix}
              {formatCurrency(payment.amount)}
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
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontVariantNumeric: 'tabular-nums' }}
            >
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
                  <Stack
                    direction="row"
                    spacing={0.75}
                    alignItems="center"
                    justifyContent="space-between"
                  >
                    <Stack
                      direction="row"
                      spacing={0.75}
                      alignItems="flex-start"
                      sx={{ minWidth: 0 }}
                    >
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
                    <IconButton
                      aria-label={`Copiar referência de ${actionContext}`}
                      onClick={() => onCopyReference(payment.reference!)}
                      sx={{ minWidth: 44, minHeight: 44 }}
                    >
                      <ContentCopyIcon fontSize="small" />
                    </IconButton>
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
                aria-expanded={expanded}
                onClick={() => setExpanded(prev => !prev)}
                endIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                sx={{ minHeight: 44, px: 1 }}
              >
                {expanded
                  ? 'Ocultar alocações'
                  : `Ver ${allocations.length} alocações`}
              </Button>
              <Collapse in={expanded} timeout="auto" unmountOnExit>
                <Stack spacing={1} sx={{ mt: 1 }}>
                  {allocations.map(alloc => {
                    const allocIsPayable = Boolean(alloc.payableInstallment);
                    const allocEntityName = getAllocationCounterpartName(alloc);
                    const allocInstallmentLabel =
                      getAllocationInstallmentLabel(alloc);
                    const allocLink = buildAccountDeepLink(alloc);

                    return (
                      <Box
                        key={alloc.id}
                        sx={{
                          p: 1,
                          bgcolor: 'background.default',
                          borderRadius: 1,
                          border: 1,
                          borderColor: 'divider',
                        }}
                      >
                        <Box
                          sx={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 1,
                          }}
                        >
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={600} noWrap>
                              {allocEntityName}
                            </Typography>
                            {allocInstallmentLabel && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                              >
                                Parcela {allocInstallmentLabel}
                              </Typography>
                            )}
                          </Box>
                          <Typography
                            variant="body2"
                            fontWeight={600}
                            sx={{
                              color: allocIsPayable
                                ? 'error.main'
                                : 'success.main',
                              fontVariantNumeric: 'tabular-nums',
                              flexShrink: 0,
                            }}
                          >
                            {formatCurrency(alloc.amount)}
                          </Typography>
                        </Box>
                        {allocLink && (
                          <Button
                            size="small"
                            variant="text"
                            endIcon={<OpenInNewIcon fontSize="small" />}
                            onClick={() => onOpenAccount(allocLink)}
                            sx={{
                              mt: 0.5,
                              minHeight: 44,
                              textTransform: 'none',
                            }}
                          >
                            Ver conta
                          </Button>
                        )}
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
        {accountLink && (
          <MenuItem onClick={handleOpenAccount} sx={{ minHeight: 44 }}>
            <ListItemIcon>
              <OpenInNewIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Ver conta</ListItemText>
          </MenuItem>
        )}
        {canEdit && (
          <MenuItem onClick={handleEdit} sx={{ minHeight: 44 }}>
            <ListItemIcon>
              <EditIcon fontSize="small" color="primary" />
            </ListItemIcon>
            <ListItemText>Editar</ListItemText>
          </MenuItem>
        )}
        {canDelete && (
          <MenuItem
            onClick={handleDelete}
            sx={{ minHeight: 44, color: 'error.main' }}
          >
            <ListItemIcon>
              <DeleteIcon fontSize="small" color="error" />
            </ListItemIcon>
            <ListItemText>Excluir / estornar</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </Card>
  );
};
