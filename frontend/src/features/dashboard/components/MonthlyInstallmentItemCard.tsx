import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import PayableIcon from '@mui/icons-material/Payments';
import ReceivableIcon from '@mui/icons-material/RequestQuote';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { formatLocalDate } from '@/shared/utils/dateUtils';
import { formatCurrency } from '@/shared/utils/currencyUtils';
import type { MonthlyInstallmentItem } from '../types/monthlyInstallments';
import {
  formatInstallmentBadge,
  formatRelativeDueLabel,
} from '../utils/monthlyInstallmentsPresentation';

interface MonthlyInstallmentItemCardProps {
  item: MonthlyInstallmentItem;
  isMobile: boolean;
  onViewAccount: (item: MonthlyInstallmentItem) => void;
}

function getTagChipStyles(
  color: string | null | undefined
): Record<string, unknown> {
  if (!color) {
    return {
      bgcolor: 'action.hover',
      color: 'text.secondary',
      borderColor: 'divider',
    };
  }

  return {
    bgcolor: alpha(color, 0.14),
    color,
    borderColor: alpha(color, 0.34),
  };
}

export function MonthlyInstallmentItemCard({
  item,
  isMobile,
  onViewAccount,
}: MonthlyInstallmentItemCardProps) {
  const isPayable = item.accountType === 'PAYABLE';
  const isOverdue = item.daysUntilDue < 0;
  const isDueToday = item.daysUntilDue === 0;
  const isPartial = item.status === 'PARTIAL' && item.settledAmount > 0;
  const relativeDueLabel = formatRelativeDueLabel(item.daysUntilDue);
  const installmentLabel = formatInstallmentBadge(
    item.installmentNumber,
    item.totalInstallments
  );

  const urgencyTextColor = isOverdue
    ? 'error.main'
    : isDueToday
      ? 'warning.dark'
      : 'text.secondary';

  return (
    <Box
      component="article"
      data-testid={`monthly-installment-card-${item.installmentId}`}
      sx={{
        border: 1,
        borderColor: isOverdue
          ? theme => alpha(theme.palette.error.main, 0.32)
          : isDueToday
            ? theme => alpha(theme.palette.warning.main, 0.36)
            : 'divider',
        borderRadius: 2,
        bgcolor: 'background.paper',
        p: 1.5,
        transition: 'border-color 150ms ease, background-color 150ms ease',
        '&:hover': {
          borderColor: isOverdue
            ? theme => alpha(theme.palette.error.main, 0.55)
            : isDueToday
              ? theme => alpha(theme.palette.warning.main, 0.6)
              : 'text.disabled',
        },
      }}
    >
      <Stack spacing={1}>
        <Stack
          direction="row"
          spacing={1}
          justifyContent="space-between"
          alignItems="flex-start"
        >
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="center"
            minWidth={0}
          >
            {isPayable ? (
              <PayableIcon
                sx={{ fontSize: 18, color: 'error.main', flexShrink: 0 }}
              />
            ) : (
              <ReceivableIcon
                sx={{ fontSize: 18, color: 'success.main', flexShrink: 0 }}
              />
            )}
            <Typography
              variant="body2"
              fontWeight={700}
              noWrap
              title={item.counterpartyName}
              sx={{ color: 'text.primary' }}
            >
              {item.counterpartyName}
            </Typography>
          </Stack>

          <Typography
            variant="body2"
            fontWeight={700}
            sx={{
              color: isPayable ? 'text.primary' : 'success.dark',
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {formatCurrency(item.pendingAmount)}
          </Typography>
        </Stack>

        <Stack
          direction="row"
          spacing={0.75}
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
        >
          <Typography
            variant="caption"
            fontWeight={600}
            sx={{ color: urgencyTextColor }}
          >
            {relativeDueLabel}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            ({formatLocalDate(item.dueDate)})
          </Typography>
          <Typography variant="caption" color="text.disabled">
            •
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {installmentLabel}
          </Typography>
        </Stack>

        {isPartial && (
          <Typography
            variant="caption"
            sx={{
              color: 'info.dark',
              bgcolor: theme => alpha(theme.palette.info.main, 0.1),
              px: 0.75,
              py: 0.25,
              borderRadius: 1,
              alignSelf: 'flex-start',
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 500,
            }}
          >
            Parcial • {formatCurrency(item.settledAmount)} já{' '}
            {isPayable ? 'pago' : 'recebido'}
          </Typography>
        )}

        <Stack
          direction="row"
          spacing={1}
          justifyContent="space-between"
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
          sx={{ pt: 0.25 }}
        >
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="center"
            flexWrap="wrap"
            useFlexGap
            minWidth={0}
            sx={{ flex: 1 }}
          >
            {item.categoryName && (
              <Typography
                variant="caption"
                color="text.secondary"
                noWrap
                sx={{ maxWidth: 160, fontWeight: 500 }}
              >
                {item.categoryName}
              </Typography>
            )}
            {item.tags.slice(0, 2).map(tag => (
              <Chip
                key={tag.id}
                size="small"
                variant="outlined"
                label={tag.name}
                sx={{
                  height: 20,
                  '& .MuiChip-label': { px: 0.75, fontSize: '0.6875rem' },
                  ...getTagChipStyles(tag.color),
                }}
              />
            ))}
            {item.tags.length > 2 && (
              <Chip
                size="small"
                variant="outlined"
                label={`+${item.tags.length - 2}`}
                sx={{
                  height: 20,
                  bgcolor: 'action.hover',
                  '& .MuiChip-label': { px: 0.75, fontSize: '0.6875rem' },
                }}
              />
            )}
          </Stack>

          <Button
            size={isMobile ? 'medium' : 'small'}
            variant="outlined"
            color="inherit"
            endIcon={<OpenInNewIcon sx={{ fontSize: 15 }} />}
            onClick={() => onViewAccount(item)}
            sx={{
              minHeight: isMobile ? 40 : 32,
              borderColor: 'divider',
              color: 'text.primary',
              flexShrink: 0,
            }}
          >
            Ver conta
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}
