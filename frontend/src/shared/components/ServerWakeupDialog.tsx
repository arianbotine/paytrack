import { useEffect, useId, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  LinearProgress,
  Stack,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import CloudOff from '@mui/icons-material/CloudOff';
import CloudQueue from '@mui/icons-material/CloudQueue';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import Refresh from '@mui/icons-material/Refresh';
import { useReducedMotion } from 'framer-motion';
import { serverWakeupCoordinator } from '../../lib/api/serverWakeupCoordinator';
import { useUIStore, type ServerWakeupStatus } from '../../lib/stores/uiStore';

function formatElapsedTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function getWakingStageLabel(elapsedSeconds: number): string {
  if (elapsedSeconds < 10) {
    return 'Verificando disponibilidade do serviço...';
  }
  if (elapsedSeconds < 25) {
    return 'Inicializando o servidor de aplicação...';
  }
  if (elapsedSeconds < 45) {
    return 'Estabelecendo conexão com o banco de dados...';
  }
  return 'Finalizando inicialização do ambiente...';
}

function calculateWakingProgress(elapsedSeconds: number): number {
  if (elapsedSeconds <= 0) {
    return 6;
  }
  const curved = 92 * (1 - Math.exp(-elapsedSeconds / 22));
  return Math.min(92, Math.max(6, Math.round(curved)));
}

function getStatusCopy(status: ServerWakeupStatus): {
  title: string;
  subtitle: string;
} {
  switch (status) {
    case 'ready':
      return {
        title: 'Conexão restabelecida',
        subtitle: 'Retomando seus dados...',
      };
    case 'offline':
      return {
        title: 'Sem conexão com a internet',
        subtitle:
          'Verifique sua rede. A reconexão acontecerá automaticamente assim que a internet voltar.',
      };
    case 'failed':
      return {
        title: 'O servidor está demorando para responder',
        subtitle:
          'Não foi possível estabelecer conexão no momento. Tente novamente ou recarregue a página.',
      };
    case 'waking':
    case 'idle':
    default:
      return {
        title: 'Conectando ao servidor',
        subtitle:
          'O servidor do PayTrack está iniciando após um período sem uso. Você será reconectado automaticamente.',
      };
  }
}

/**
 * Diálogo centralizado de status de conexão e recuperação de cold start.
 */
export function ServerWakeupDialog() {
  const theme = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();
  const serverWakeup = useUIStore(state => state.serverWakeup);
  const { status, startedAt } = serverWakeup;
  const isOpen = status !== 'idle';

  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (isOpen && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [isOpen]);

  useEffect(() => {
    if (status !== 'waking' || !startedAt) {
      if (status === 'idle') {
        setElapsedSeconds(0);
      }
      return;
    }

    const updateElapsed = () => {
      setElapsedSeconds(
        Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
      );
    };

    updateElapsed();
    const timer = setInterval(updateElapsed, 1000);
    return () => clearInterval(timer);
  }, [status, startedAt]);

  const { title, subtitle } = getStatusCopy(status);
  const progressValue =
    status === 'ready' ? 100 : calculateWakingProgress(elapsedSeconds);
  const stageLabel = getWakingStageLabel(elapsedSeconds);

  const badgeColors = (() => {
    switch (status) {
      case 'ready':
        return {
          bg:
            theme.palette.success.lighter ??
            alpha(theme.palette.success.main, 0.12),
          fg: theme.palette.success.main,
          ring: alpha(theme.palette.success.main, 0.2),
        };
      case 'offline':
        return {
          bg:
            theme.palette.warning.lighter ??
            alpha(theme.palette.warning.main, 0.12),
          fg: theme.palette.warning.main,
          ring: alpha(theme.palette.warning.main, 0.2),
        };
      case 'failed':
        return {
          bg:
            theme.palette.error.lighter ??
            alpha(theme.palette.error.main, 0.12),
          fg: theme.palette.error.main,
          ring: alpha(theme.palette.error.main, 0.2),
        };
      case 'waking':
      case 'idle':
      default:
        return {
          bg:
            theme.palette.primary.lighter ??
            alpha(theme.palette.primary.main, 0.12),
          fg: theme.palette.primary.main,
          ring: alpha(theme.palette.primary.main, 0.22),
        };
    }
  })();

  const renderStatusIcon = () => {
    switch (status) {
      case 'ready':
        return (
          <CheckCircleOutline sx={{ fontSize: 28, color: badgeColors.fg }} />
        );
      case 'offline':
        return <CloudOff sx={{ fontSize: 28, color: badgeColors.fg }} />;
      case 'failed':
        return <ErrorOutline sx={{ fontSize: 28, color: badgeColors.fg }} />;
      case 'waking':
      case 'idle':
      default:
        return <CloudQueue sx={{ fontSize: 28, color: badgeColors.fg }} />;
    }
  };

  return (
    <Dialog
      open={isOpen}
      maxWidth="xs"
      fullWidth
      aria-labelledby={titleId}
      data-testid="server-wakeup-dialog"
      data-status={status}
      PaperProps={{
        sx: {
          borderRadius: 3,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          backgroundImage: 'none',
        },
      }}
    >
      <DialogContent sx={{ py: 4, px: 3.5 }}>
        <Box
          display="flex"
          flexDirection="column"
          alignItems="center"
          textAlign="center"
          gap={2.5}
        >
          <Box
            aria-hidden="true"
            sx={{
              position: 'relative',
              width: 64,
              height: 64,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {status === 'waking' && (
              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '50%',
                  border: `2px solid ${badgeColors.ring}`,
                  ...(prefersReducedMotion
                    ? {}
                    : {
                        animation: 'wakeupPulse 2s ease-out infinite',
                        '@keyframes wakeupPulse': {
                          '0%': {
                            transform: 'scale(0.92)',
                            opacity: 0.75,
                          },
                          '70%': {
                            transform: 'scale(1.18)',
                            opacity: 0,
                          },
                          '100%': {
                            transform: 'scale(1.18)',
                            opacity: 0,
                          },
                        },
                      }),
                }}
              />
            )}
            <Box
              sx={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                bgcolor: badgeColors.bg,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {renderStatusIcon()}
            </Box>
          </Box>

          <Box
            role="status"
            aria-live="polite"
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 1,
              width: '100%',
            }}
          >
            <Typography
              id={titleId}
              variant="h5"
              fontWeight={600}
              color="text.primary"
            >
              {title}
            </Typography>

            <Typography variant="body2" color="text.secondary">
              {subtitle}
            </Typography>
          </Box>

          {(status === 'waking' || status === 'ready') && (
            <Box
              sx={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: 1.25,
              }}
            >
              <LinearProgress
                variant="determinate"
                value={progressValue}
                color={status === 'ready' ? 'success' : 'primary'}
                aria-label="Progresso de conexão com o servidor"
                sx={{
                  height: 6,
                  borderRadius: 999,
                  '& .MuiLinearProgress-bar': {
                    borderRadius: 999,
                    transition: prefersReducedMotion
                      ? 'none'
                      : 'transform 0.4s ease-out',
                  },
                }}
              />

              {status === 'waking' && (
                <>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    fontWeight={500}
                    sx={{ minHeight: 22 }}
                  >
                    {stageLabel}
                  </Typography>

                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatElapsedTime(elapsedSeconds)} decorridos · costuma
                    levar ~50s
                  </Typography>
                </>
              )}
            </Box>
          )}

          {status === 'offline' && (
            <Typography
              variant="caption"
              color="text.secondary"
              fontWeight={500}
            >
              Aguardando retorno da conexão...
            </Typography>
          )}

          {status === 'failed' && (
            <Stack spacing={1.25} sx={{ width: '100%', pt: 0.5 }}>
              <Button
                variant="contained"
                fullWidth
                startIcon={<Refresh />}
                onClick={() => {
                  void serverWakeupCoordinator.retryNow();
                }}
              >
                Tentar novamente
              </Button>
              <Button
                variant="outlined"
                color="inherit"
                fullWidth
                onClick={() => {
                  globalThis.location.reload();
                }}
              >
                Recarregar página
              </Button>
            </Stack>
          )}
        </Box>
      </DialogContent>
    </Dialog>
  );
}
