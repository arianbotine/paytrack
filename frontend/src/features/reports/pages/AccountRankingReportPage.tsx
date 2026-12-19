import { useState } from 'react';
import {
  Box,
  Button,
  Container,
  Grid,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import MilitaryTechIcon from '@mui/icons-material/MilitaryTech';
import { EmptyState, TableSkeleton } from '@/shared/components';
import { useUIStore } from '@/lib/stores/uiStore';
import { formatCurrency } from '@/shared/utils/currencyUtils';
import {
  fetchAllAccountRankingReport,
  useAccountRankingReport,
} from '../hooks/useReports';
import { exportAccountRankingReportToCSV } from '../utils/export-report';
import type {
  AccountRankingPeriodType,
  AccountRankingGroupBy,
  AccountRankingReportFilters,
  AccountRankingReportResponse,
  AccountRankingSortOrder,
  AccountRankingTypeFilter,
} from '../types';

const TOP_RANKING_LIMIT = 10;
const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

interface RankingSectionProps {
  title: string;
  type: Exclude<AccountRankingTypeFilter, 'ALL'>;
  groupBy: AccountRankingGroupBy;
  data?: AccountRankingReportResponse;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

function RankingSection({
  title,
  type,
  groupBy,
  data,
  isLoading,
  isError,
  onRetry,
}: RankingSectionProps) {
  const table = (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>Posição</TableCell>
          <TableCell>
            {groupBy === 'CATEGORY' ? 'Categoria' : 'Fornecedor / Cliente'}
          </TableCell>
          <TableCell align="right">Valor no período</TableCell>
        </TableRow>
      </TableHead>
      {isLoading ? (
        <TableBody>
          <TableSkeleton rows={TOP_RANKING_LIMIT} columns={3} />
        </TableBody>
      ) : (
        <TableBody>
          {data?.data.slice(0, TOP_RANKING_LIMIT).map((item, index) => {
            const position = index + 1;
            const positionIcon =
              position === 1 ? (
                <EmojiEventsIcon
                  aria-hidden="true"
                  fontSize="small"
                  sx={{ color: 'warning.main' }}
                />
              ) : position <= 3 ? (
                <MilitaryTechIcon
                  aria-hidden="true"
                  fontSize="small"
                  sx={{
                    color: position === 2 ? 'text.secondary' : 'warning.dark',
                  }}
                />
              ) : null;

            return (
              <TableRow
                key={`${item.type}-${item.groupId ?? item.groupName}`}
                hover
              >
                <TableCell>
                  <Stack direction="row" spacing={0.75} alignItems="center">
                    {positionIcon}
                    <Typography
                      component="span"
                      variant="body2"
                      fontWeight={position <= 3 ? 600 : 400}
                    >
                      {position}
                    </Typography>
                  </Stack>
                </TableCell>
                <TableCell>{item.groupName}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>
                  {formatCurrency(item.totalAmount)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      )}
    </Table>
  );

  return (
    <Stack spacing={1.5}>
      <Typography variant="h6" component="h2" fontWeight={600}>
        {title}
      </Typography>
      {isError ? (
        <EmptyState
          variant="error"
          title={`Erro ao carregar ${title.toLowerCase()}`}
          description="Não foi possível carregar as contas do período. Tente novamente."
          actionLabel="Recarregar"
          onAction={onRetry}
        />
      ) : isLoading ? (
        <Paper variant="outlined">
          <TableContainer>{table}</TableContainer>
        </Paper>
      ) : !data || data.data.length === 0 ? (
        <EmptyState
          variant="no-results"
          title={`Nenhuma conta ${type === 'PAYABLE' ? 'a pagar' : 'a receber'} encontrada`}
          description="Não há parcelas com vencimento no período selecionado."
        />
      ) : (
        <Paper variant="outlined">
          <TableContainer>{table}</TableContainer>
        </Paper>
      )}
    </Stack>
  );
}

import { FilterPanel } from '../../../shared/components/filters';
import { useStagedFilters } from '../../../shared/hooks/useStagedFilters';

interface AccountRankingFilterState {
  periodType: AccountRankingPeriodType;
  year: number;
  month: number;
  sortOrder: AccountRankingSortOrder;
  groupBy: AccountRankingGroupBy;
}

export default function AccountRankingReportPage() {
  const showNotification = useUIStore(state => state.showNotification);
  const currentDate = new Date();
  const [appliedFilters, setAppliedFilters] =
    useState<AccountRankingFilterState>({
      periodType: 'YEAR',
      year: currentDate.getFullYear(),
      month: currentDate.getMonth() + 1,
      sortOrder: 'DESC',
      groupBy: 'COUNTERPARTY',
    });
  const {
    draft,
    hasPendingChanges,
    pendingCount,
    updateDraft,
    apply,
    discard,
  } = useStagedFilters<AccountRankingFilterState>({
    applied: appliedFilters,
    onApply: setAppliedFilters,
  });
  const { periodType, year, month, sortOrder, groupBy } = appliedFilters;
  const [isExporting, setIsExporting] = useState(false);

  const periodFilters = {
    periodType,
    year,
    ...(periodType === 'MONTH' ? { month } : {}),
    sortOrder,
    groupBy,
    take: TOP_RANKING_LIMIT,
  };
  const payableFilters: AccountRankingReportFilters = {
    ...periodFilters,
    type: 'PAYABLE',
  };
  const receivableFilters: AccountRankingReportFilters = {
    ...periodFilters,
    type: 'RECEIVABLE',
  };
  const payableReport = useAccountRankingReport(payableFilters);
  const receivableReport = useAccountRankingReport(receivableFilters);
  const isLoading = payableReport.isLoading || receivableReport.isLoading;
  const totalAccounts =
    (payableReport.data?.total ?? 0) + (receivableReport.data?.total ?? 0);

  function updatePeriodType(value: AccountRankingPeriodType) {
    updateDraft('periodType', value);
  }

  async function handleExport() {
    setIsExporting(true);
    try {
      const filters = {
        periodType,
        year,
        ...(periodType === 'MONTH' ? { month } : {}),
        sortOrder,
        groupBy,
      };
      const [payableReport, receivableReport] = await Promise.all([
        fetchAllAccountRankingReport({ ...filters, type: 'PAYABLE' }),
        fetchAllAccountRankingReport({ ...filters, type: 'RECEIVABLE' }),
      ]);
      exportAccountRankingReportToCSV(
        payableReport.data,
        receivableReport.data,
        filters
      );
    } catch {
      showNotification(
        'Não foi possível exportar o ranking. Tente novamente.',
        'error'
      );
    } finally {
      setIsExporting(false);
    }
  }

  const years = Array.from(
    { length: currentDate.getFullYear() - 1999 + 1 },
    (_, index) => currentDate.getFullYear() + 1 - index
  );

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Stack spacing={3}>
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="center"
          gap={2}
          flexWrap="wrap"
        >
          <Box>
            <Typography variant="h4" component="h1" fontWeight={700}>
              Ranking de Contas
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Rankings separados de contas a pagar e a receber, ordenados pelo
              valor das parcelas com vencimento no período.
            </Typography>
          </Box>
          <Button
            variant="outlined"
            startIcon={<FileDownloadIcon />}
            onClick={handleExport}
            disabled={isLoading || isExporting || !totalAccounts}
          >
            {isExporting ? 'Exportando...' : 'Exportar CSV'}
          </Button>
        </Box>

        <FilterPanel
          mode="staged"
          collapsible={false}
          hasPendingChanges={hasPendingChanges}
          pendingCount={pendingCount}
          onApply={apply}
          onDiscard={discard}
          sx={{ mb: 0 }}
        >
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={6} md={3}>
              <ToggleButtonGroup
                exclusive
                fullWidth
                size="small"
                value={draft.periodType}
                aria-label="Tipo de período"
                onChange={(_, value: AccountRankingPeriodType | null) => {
                  if (value) updatePeriodType(value);
                }}
              >
                <ToggleButton value="YEAR" sx={{ flex: 1 }}>
                  Anual
                </ToggleButton>
                <ToggleButton value="MONTH" sx={{ flex: 1 }}>
                  Mensal
                </ToggleButton>
              </ToggleButtonGroup>
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField
                select
                fullWidth
                size="small"
                label="Ano"
                value={draft.year}
                onChange={event => {
                  updateDraft('year', Number(event.target.value));
                }}
              >
                {years.map(option => (
                  <MenuItem key={option} value={option}>
                    {option}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            {draft.periodType === 'MONTH' && (
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Mês"
                  value={draft.month}
                  onChange={event => {
                    updateDraft('month', Number(event.target.value));
                  }}
                >
                  {MONTHS.map((label, index) => (
                    <MenuItem key={label} value={index + 1}>
                      {label}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
            )}
            <Grid item xs={12} md={draft.periodType === 'MONTH' ? 4 : 7}>
              <ToggleButtonGroup
                exclusive
                fullWidth
                size="small"
                value={draft.sortOrder}
                aria-label="Ordenação do ranking"
                onChange={(_, value: AccountRankingSortOrder | null) => {
                  if (value) {
                    updateDraft('sortOrder', value);
                  }
                }}
              >
                <ToggleButton value="DESC" sx={{ flex: 1 }}>
                  Maior valor primeiro
                </ToggleButton>
                <ToggleButton value="ASC" sx={{ flex: 1 }}>
                  Menor valor primeiro
                </ToggleButton>
              </ToggleButtonGroup>
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <TextField
                select
                fullWidth
                size="small"
                label="Agrupar por"
                value={draft.groupBy}
                onChange={event => {
                  updateDraft(
                    'groupBy',
                    event.target.value as AccountRankingGroupBy
                  );
                }}
              >
                <MenuItem value="COUNTERPARTY">Fornecedor / Cliente</MenuItem>
                <MenuItem value="CATEGORY">Categoria</MenuItem>
              </TextField>
            </Grid>
          </Grid>
        </FilterPanel>

        <Grid container spacing={2}>
          <Grid item xs={12} lg={6} sx={{ minWidth: 0 }}>
            <RankingSection
              title="Top 10 de contas a pagar"
              type="PAYABLE"
              groupBy={groupBy}
              data={payableReport.data}
              isLoading={payableReport.isLoading}
              isError={payableReport.isError}
              onRetry={() => payableReport.refetch()}
            />
          </Grid>
          <Grid item xs={12} lg={6} sx={{ minWidth: 0 }}>
            <RankingSection
              title="Top 10 de contas a receber"
              type="RECEIVABLE"
              groupBy={groupBy}
              data={receivableReport.data}
              isLoading={receivableReport.isLoading}
              isError={receivableReport.isError}
              onRetry={() => receivableReport.refetch()}
            />
          </Grid>
        </Grid>
      </Stack>
    </Container>
  );
}
