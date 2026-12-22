import { useEffect, useState } from 'react';
import { useIsFetching } from '@tanstack/react-query';
import { Box, LinearProgress } from '@mui/material';

const QUERY_INDICATOR_DELAY_MS = 150;

interface NavigationProgressBarProps {
  isRouteLoading: boolean;
  color?: 'primary' | 'secondary' | 'inherit';
}

/**
 * Barra de progresso discreta no topo do layout que responde imediatamente durante
 * o carregamento de chunks de rota e após um curto atraso em buscas de dados lentas.
 */
export function NavigationProgressBar({
  isRouteLoading,
  color = 'primary',
}: Readonly<NavigationProgressBarProps>) {
  const fetchingCount = useIsFetching();
  const [showQueryProgress, setShowQueryProgress] = useState(false);

  useEffect(() => {
    if (fetchingCount === 0) {
      setShowQueryProgress(false);
      return;
    }

    const timer = setTimeout(() => {
      setShowQueryProgress(true);
    }, QUERY_INDICATOR_DELAY_MS);

    return () => clearTimeout(timer);
  }, [fetchingCount]);

  const visible = isRouteLoading || showQueryProgress;

  if (!visible) {
    return null;
  }

  return (
    <Box
      data-testid="navigation-progress-bar"
      sx={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1,
        pointerEvents: 'none',
      }}
    >
      <LinearProgress
        color={color}
        aria-label="Carregando conteúdo"
        sx={{
          height: 3,
          borderRadius: 0,
          bgcolor: 'transparent',
        }}
      />
    </Box>
  );
}
