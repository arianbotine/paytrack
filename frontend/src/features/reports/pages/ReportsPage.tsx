import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import LeaderboardIcon from '@mui/icons-material/Leaderboard';
import ListAltIcon from '@mui/icons-material/ListAlt';
import PaymentIcon from '@mui/icons-material/Payment';
import { Box, Card, CardActionArea, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import { PageHeader } from '../../../shared/components';

type ReportAccentKey = 'success' | 'warning' | 'primary' | 'info';

interface ReportCardItem {
  id: string;
  title: string;
  description: string;
  highlights: string;
  icon: typeof ArrowForwardRoundedIcon;
  accent: ReportAccentKey;
  path: string;
  enabled: boolean;
}

const REPORT_ITEMS: readonly ReportCardItem[] = [
  {
    id: 'payments',
    title: 'Pagamentos Realizados',
    description:
      'Acompanhe entradas e saídas liquidadas por período, com visão gráfica e detalhamento por baixa.',
    highlights: 'Gráficos, período e exportação CSV',
    icon: PaymentIcon,
    accent: 'success',
    path: '/reports/payments',
    enabled: true,
  },
  {
    id: 'pending-accounts',
    title: 'Contas Pendentes',
    description:
      'Consulte saldos em aberto a pagar e a receber, separando parcelas a vencer e em atraso.',
    highlights: 'A vencer, em atraso e exportação CSV',
    icon: HourglassEmptyIcon,
    accent: 'warning',
    path: '/reports/pending-accounts',
    enabled: true,
  },
  {
    id: 'account-ranking',
    title: 'Ranking de Contas',
    description:
      'Compare os maiores volumes de contas a pagar e a receber agrupados por período.',
    highlights: 'Comparativo por período e exportação CSV',
    icon: LeaderboardIcon,
    accent: 'primary',
    path: '/reports/account-ranking',
    enabled: true,
  },
  {
    id: 'installment-items',
    title: 'Itens por Tag',
    description:
      'Detalhe itens de parcelas filtrando e agrupando por tags e categorias de despesas.',
    highlights: 'Filtros por tag, agrupamento e CSV',
    icon: ListAltIcon,
    accent: 'info',
    path: '/reports/installment-items',
    enabled: true,
  },
];

export default function ReportsPage() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  return (
    <Box
      component="section"
      aria-label="Seleção de relatórios"
      sx={{ maxWidth: 1120 }}
    >
      <PageHeader
        title="Relatórios"
        subtitle="Visualize e analise dados financeiros da sua organização"
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            sm: 'repeat(2, minmax(0, 1fr))',
          },
          gap: { xs: 2, sm: 2.5 },
          alignItems: 'stretch',
        }}
      >
        {REPORT_ITEMS.map(report => {
          const IconComponent = report.icon;
          const accentPalette = theme.palette[report.accent];
          const accentColor = isDark ? accentPalette.light : accentPalette.main;
          const iconColor = isDark ? accentPalette.light : accentPalette.dark;
          const actionColor = isDark
            ? theme.palette.primary.light
            : theme.palette.primary.main;

          return (
            <Card
              key={report.id}
              sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                bgcolor: 'background.paper',
                borderRadius: '12px',
                border: '1px solid',
                borderColor: 'divider',
                opacity: report.enabled ? 1 : 0.6,
                transition:
                  'border-color 180ms cubic-bezier(0.2, 0, 0, 1), background-color 180ms cubic-bezier(0.2, 0, 0, 1)',
                ...(report.enabled && {
                  '&:hover': {
                    borderColor: alpha(accentColor, 0.55),
                    bgcolor: isDark
                      ? alpha(accentColor, 0.06)
                      : alpha(accentColor, 0.025),
                  },
                  '&:hover .report-card-arrow': {
                    transform: 'translateX(3px)',
                  },
                  '&:has(.MuiCardActionArea-root:focus-visible)': {
                    borderColor: theme.palette.primary.main,
                  },
                }),
              }}
            >
              <CardActionArea
                component={RouterLink}
                to={report.path}
                disabled={!report.enabled}
                sx={{
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'stretch',
                  justifyContent: 'space-between',
                  p: { xs: 2.5, sm: 3 },
                  '&:hover .MuiCardActionArea-focusHighlight': {
                    opacity: 0,
                  },
                  '&.Mui-focusVisible': {
                    outline: '2px solid',
                    outlineColor: 'primary.main',
                    outlineOffset: '-2px',
                    borderRadius: '12px',
                  },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 44,
                      height: 44,
                      flexShrink: 0,
                      borderRadius: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      bgcolor: alpha(accentColor, isDark ? 0.16 : 0.1),
                      color: iconColor,
                    }}
                  >
                    <IconComponent sx={{ fontSize: 22 }} />
                  </Box>

                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography
                      component="h2"
                      variant="h6"
                      sx={{
                        color: 'text.primary',
                        fontWeight: 600,
                        letterSpacing: '-0.01em',
                        lineHeight: 1.35,
                        mb: 0.75,
                      }}
                    >
                      {report.title}
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ lineHeight: 1.55 }}
                    >
                      {report.description}
                    </Typography>
                  </Box>
                </Box>

                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 2,
                    mt: 2.5,
                    pt: 2,
                    borderTop: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontWeight: 500, letterSpacing: '0.01em' }}
                  >
                    {report.highlights}
                  </Typography>

                  <Box
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.5,
                      flexShrink: 0,
                      color: actionColor,
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                    }}
                  >
                    <span>Abrir</span>
                    <ArrowForwardRoundedIcon
                      className="report-card-arrow"
                      aria-hidden="true"
                      sx={{
                        fontSize: 16,
                        transition:
                          'transform 180ms cubic-bezier(0.2, 0, 0, 1)',
                      }}
                    />
                  </Box>
                </Box>
              </CardActionArea>
            </Card>
          );
        })}
      </Box>
    </Box>
  );
}
