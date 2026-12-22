import { Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Grid,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { ErrorBoundary } from './ErrorBoundary';

const SLOW_ROUTE_THRESHOLD_MS = 4_000;

interface RouteLoadingFallbackProps {
  routeTitle?: string;
  onLoadingChange?: (loading: boolean) => void;
}

function RouteLoadingFallback({
  routeTitle,
  onLoadingChange,
}: Readonly<RouteLoadingFallbackProps>) {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    onLoadingChange?.(true);
    const slowTimer = setTimeout(() => {
      setIsSlow(true);
    }, SLOW_ROUTE_THRESHOLD_MS);

    return () => {
      clearTimeout(slowTimer);
      onLoadingChange?.(false);
    };
  }, [onLoadingChange]);

  const loadingMessage = routeTitle
    ? `Carregando ${routeTitle}...`
    : 'Carregando tela...';

  return (
    <Box
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="route-loading-fallback"
      sx={{ width: '100%' }}
    >
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 3 }}>
        <CircularProgress size={20} thickness={4} aria-hidden="true" />
        <Typography variant="h5" fontWeight={600} color="text.primary">
          {loadingMessage}
        </Typography>
      </Stack>

      {isSlow && (
        <Alert
          severity="info"
          sx={{ mb: 3 }}
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<RefreshIcon fontSize="small" />}
              onClick={() => globalThis.location.reload()}
            >
              Recarregar
            </Button>
          }
        >
          O carregamento está demorando mais que o habitual devido à conexão.
          Você pode aguardar ou escolher outro menu.
        </Alert>
      )}

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {[0, 1, 2].map(index => (
          <Grid item xs={12} sm={6} md={4} key={index}>
            <Paper
              variant="outlined"
              sx={{ p: 2.5, borderRadius: 2, bgcolor: 'background.paper' }}
            >
              <Skeleton variant="text" width="45%" height={20} sx={{ mb: 1 }} />
              <Skeleton variant="text" width="70%" height={34} />
            </Paper>
          </Grid>
        ))}
      </Grid>

      <Paper
        variant="outlined"
        sx={{ p: 2.5, borderRadius: 2, bgcolor: 'background.paper' }}
      >
        <Stack spacing={1.75}>
          {[0, 1, 2, 3, 4].map(index => (
            <Skeleton
              key={index}
              variant="rounded"
              height={index === 0 ? 36 : 44}
              animation="wave"
            />
          ))}
        </Stack>
      </Paper>
    </Box>
  );
}

interface RouteContentBoundaryProps {
  routeKey: string;
  routeTitle?: string;
  onLoadingChange?: (loading: boolean) => void;
  children: ReactNode;
}

/**
 * Isola o carregamento lazy e erros de renderização da rota ativa dentro do layout,
 * garantindo troca visual imediata na mudança de rota sem travar na tela anterior.
 */
export function RouteContentBoundary({
  routeKey,
  routeTitle,
  onLoadingChange,
  children,
}: Readonly<RouteContentBoundaryProps>) {
  const [retryCount, setRetryCount] = useState(0);

  return (
    <ErrorBoundary
      resetKey={routeKey}
      routeTitle={routeTitle}
      onReset={() => setRetryCount(prev => prev + 1)}
    >
      <Suspense
        key={`${routeKey}:${retryCount}`}
        fallback={
          <RouteLoadingFallback
            routeTitle={routeTitle}
            onLoadingChange={onLoadingChange}
          />
        }
      >
        {children}
      </Suspense>
    </ErrorBoundary>
  );
}
