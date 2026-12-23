import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Drawer,
  IconButton,
  InputAdornment,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import CloseIcon from '@mui/icons-material/Close';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { useNavigate } from 'react-router-dom';
import { formatCurrency } from '@/shared/utils/currencyUtils';
import { useMonthlyInstallments } from '../hooks/useMonthlyInstallments';
import type {
  MonthlyInstallmentItem,
  MonthlyInstallmentType,
} from '../types/monthlyInstallments';
import {
  buildAccountNavigationUrl,
  filterMonthlyInstallments,
  formatMonthlyCountLabel,
  groupMonthlyInstallments,
  sumMonthlyPendingAmount,
} from '../utils/monthlyInstallmentsPresentation';
import { MonthlyInstallmentItemCard } from './MonthlyInstallmentItemCard';

interface MonthlySummaryDrawerProps {
  open: boolean;
  type: MonthlyInstallmentType | null;
  summaryTotal?: number;
  summaryCount?: number;
  onClose: () => void;
}

interface InstallmentSectionProps {
  title: string;
  items: MonthlyInstallmentItem[];
  color: 'error.main' | 'warning.dark' | 'text.secondary';
  isMobile: boolean;
  onViewAccount: (item: MonthlyInstallmentItem) => void;
}

function InstallmentSection({
  title,
  items,
  color,
  isMobile,
  onViewAccount,
}: InstallmentSectionProps) {
  if (items.length === 0) return null;

  const subtotal = sumMonthlyPendingAmount(items);

  return (
    <Box component="section" sx={{ mb: 2.5 }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
        sx={{ mb: 1, px: 0.25 }}
      >
        <Typography
          variant="subtitle2"
          fontWeight={700}
          sx={{ color, letterSpacing: '0.01em' }}
        >
          {title} ({items.length})
        </Typography>
        <Typography
          variant="caption"
          fontWeight={600}
          sx={{
            color,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatCurrency(subtotal)}
        </Typography>
      </Stack>
      <Stack spacing={1.25}>
        {items.map(item => (
          <MonthlyInstallmentItemCard
            key={item.installmentId}
            item={item}
            isMobile={isMobile}
            onViewAccount={onViewAccount}
          />
        ))}
      </Stack>
    </Box>
  );
}

function DrawerLoadingSkeletons() {
  return (
    <Stack spacing={1.5} aria-label="Carregando parcelas do mês">
      {[0, 1, 2].map(index => (
        <Box
          key={index}
          sx={{
            border: 1,
            borderColor: 'divider',
            borderRadius: 2,
            p: 1.5,
          }}
        >
          <Stack spacing={1}>
            <Stack direction="row" justifyContent="space-between">
              <Skeleton variant="text" width="56%" height={22} />
              <Skeleton variant="text" width="24%" height={22} />
            </Stack>
            <Skeleton variant="text" width="64%" height={16} />
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              sx={{ pt: 0.5 }}
            >
              <Skeleton variant="rounded" width={92} height={20} />
              <Skeleton variant="rounded" width={96} height={32} />
            </Stack>
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

export function MonthlySummaryDrawer({
  open,
  type,
  summaryTotal = 0,
  summaryCount = 0,
  onClose,
}: MonthlySummaryDrawerProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');

  const { data, isLoading, isFetching, isError, refetch } =
    useMonthlyInstallments(type, open);

  useEffect(() => {
    if (!open) {
      setSearchQuery('');
    }
  }, [open, type]);

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const filteredItems = useMemo(
    () => filterMonthlyInstallments(items, searchQuery),
    [items, searchQuery]
  );
  const groupedItems = useMemo(
    () => groupMonthlyInstallments(filteredItems),
    [filteredItems]
  );

  const isPayable = type === 'PAYABLE';
  const title = isPayable ? 'A Pagar' : 'A Receber';
  const monthLabel = new Date().toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
  const displayTotal = data?.totalPendingAmount ?? summaryTotal;
  const displayCount = data?.count ?? summaryCount;
  const accentColor = isPayable ? '#dc2626' : '#16a34a';

  const handleViewAccount = (item: MonthlyInstallmentItem) => {
    onClose();
    navigate(buildAccountNavigationUrl(item));
  };

  return (
    <Drawer
      anchor={isMobile ? 'bottom' : 'right'}
      open={open}
      onClose={onClose}
      PaperProps={{
        'data-testid': 'monthly-summary-drawer',
        sx: {
          display: 'flex',
          flexDirection: 'column',
          bgcolor: 'background.default',
          ...(isMobile
            ? {
                width: '100%',
                height: '92dvh',
                maxHeight: '100dvh',
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
              }
            : {
                width: 460,
                maxWidth: '100vw',
                height: '100dvh',
                borderRadius: 0,
                borderLeft: 1,
                borderColor: 'divider',
              }),
        },
      }}
    >
      <Box
        sx={{
          px: 2,
          pt: isMobile ? 1.25 : 2,
          pb: 1.5,
          bgcolor: 'background.paper',
          borderBottom: 1,
          borderColor: 'divider',
          flexShrink: 0,
        }}
      >
        {isMobile && (
          <Box
            sx={{
              width: 36,
              height: 4,
              borderRadius: 2,
              bgcolor: 'divider',
              mx: 'auto',
              mb: 1.25,
            }}
          />
        )}

        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="flex-start"
          spacing={1}
        >
          <Box minWidth={0}>
            <Typography variant="h6" fontWeight={700} component="h2">
              {title} — Mês vigente
            </Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ textTransform: 'capitalize' }}
            >
              {monthLabel}
            </Typography>
          </Box>

          <Stack direction="row" spacing={0.25} alignItems="center">
            <Tooltip title="Atualizar lista">
              <IconButton
                onClick={() => void refetch()}
                disabled={isFetching}
                aria-label="Atualizar parcelas do mês"
                size={isMobile ? 'medium' : 'small'}
                sx={isMobile ? { minWidth: 44, minHeight: 44 } : undefined}
              >
                {isFetching ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  <RefreshIcon fontSize="small" />
                )}
              </IconButton>
            </Tooltip>

            <Tooltip title="Fechar">
              <IconButton
                onClick={onClose}
                aria-label="Fechar detalhamento mensal"
                size={isMobile ? 'medium' : 'small'}
                edge="end"
                sx={isMobile ? { minWidth: 44, minHeight: 44 } : undefined}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>

        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          spacing={1}
          sx={{
            mt: 1.5,
            px: 1.25,
            py: 0.875,
            borderRadius: 1.5,
            bgcolor: alpha(accentColor, 0.08),
            border: 1,
            borderColor: alpha(accentColor, 0.2),
          }}
        >
          <Box>
            <Typography
              variant="caption"
              color="text.secondary"
              display="block"
            >
              Total em aberto
            </Typography>
            <Typography
              variant="subtitle1"
              fontWeight={700}
              sx={{ color: accentColor, fontVariantNumeric: 'tabular-nums' }}
            >
              {formatCurrency(displayTotal)}
            </Typography>
          </Box>
          <Typography
            variant="caption"
            fontWeight={600}
            sx={{
              color: accentColor,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatMonthlyCountLabel(displayCount)}
          </Typography>
        </Stack>

        {items.length > 0 && !isLoading && (
          <Box sx={{ mt: 1.25 }}>
            <TextField
              size="small"
              fullWidth
              placeholder={
                isPayable
                  ? 'Buscar fornecedor, categoria ou tag...'
                  : 'Buscar cliente, categoria ou tag...'
              }
              value={searchQuery}
              onChange={event => setSearchQuery(event.target.value)}
              inputProps={{
                'aria-label': 'Buscar parcelas do mês vigente',
              }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
                endAdornment: searchQuery ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Limpar busca"
                      onClick={() => setSearchQuery('')}
                    >
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              }}
            />
          </Box>
        )}
      </Box>

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          px: 2,
          pt: 2,
          pb: isMobile ? 'max(20px, env(safe-area-inset-bottom))' : 2,
        }}
      >
        {isLoading ? (
          <DrawerLoadingSkeletons />
        ) : isError && items.length === 0 ? (
          <Alert
            severity="error"
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => void refetch()}
              >
                Tentar novamente
              </Button>
            }
          >
            Não foi possível carregar as parcelas do mês vigente.
          </Alert>
        ) : items.length === 0 ? (
          <Stack
            spacing={1}
            alignItems="center"
            justifyContent="center"
            sx={{ py: 6, textAlign: 'center' }}
          >
            <CheckCircleOutlineIcon
              sx={{ fontSize: 40, color: 'success.main', opacity: 0.85 }}
            />
            <Typography variant="subtitle2" fontWeight={600}>
              Nenhuma parcela em aberto neste mês.
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Todas as parcelas de {title.toLowerCase()} do mês vigente estão
              quitadas ou não há lançamentos.
            </Typography>
          </Stack>
        ) : filteredItems.length === 0 ? (
          <Stack
            spacing={1.5}
            alignItems="center"
            justifyContent="center"
            sx={{ py: 6, textAlign: 'center' }}
          >
            <Typography variant="body2" color="text.secondary">
              Nenhuma parcela encontrada para a busca informada.
            </Typography>
            <Button
              size="small"
              variant="outlined"
              onClick={() => setSearchQuery('')}
            >
              Limpar busca
            </Button>
          </Stack>
        ) : (
          <>
            <InstallmentSection
              title="Vencidas"
              items={groupedItems.overdue}
              color="error.main"
              isMobile={isMobile}
              onViewAccount={handleViewAccount}
            />
            <InstallmentSection
              title="Vence hoje"
              items={groupedItems.dueToday}
              color="warning.dark"
              isMobile={isMobile}
              onViewAccount={handleViewAccount}
            />
            <InstallmentSection
              title="A vencer"
              items={groupedItems.upcoming}
              color="text.secondary"
              isMobile={isMobile}
              onViewAccount={handleViewAccount}
            />
          </>
        )}
      </Box>
    </Drawer>
  );
}
