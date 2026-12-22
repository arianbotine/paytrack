import { Component, ErrorInfo, ReactNode } from 'react';
import { Box, Typography, Button, Paper, Stack, alpha } from '@mui/material';
import ErrorIcon from '@mui/icons-material/ErrorOutline';
import RefreshIcon from '@mui/icons-material/Refresh';
import { isChunkLoadError } from '../../lib/routing/moduleLoader';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  resetKey?: string | number;
  onReset?: () => void;
  routeTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      error,
      errorInfo: null,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({
      error,
      errorInfo,
    });

    console.error('Error caught by boundary:', error, errorInfo);
  }

  componentDidUpdate(prevProps: Props) {
    if (
      this.state.hasError &&
      this.props.resetKey !== undefined &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({
        hasError: false,
        error: null,
        errorInfo: null,
      });
    }
  }

  handleRetry = () => {
    if (this.props.onReset) {
      this.setState({
        hasError: false,
        error: null,
        errorInfo: null,
      });
      this.props.onReset();
      return;
    }
    window.location.reload();
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const chunkError = isChunkLoadError(this.state.error);
      const title = chunkError
        ? this.props.routeTitle
          ? `Não foi possível carregar ${this.props.routeTitle}`
          : 'Não foi possível carregar esta tela'
        : 'Algo deu errado';
      const description = chunkError
        ? 'Houve uma instabilidade de rede ou uma atualização do sistema. Tente novamente ou recarregue a página.'
        : 'Ocorreu um erro inesperado. Tente novamente ou entre em contato com o suporte se o problema persistir.';

      return (
        <Box
          data-testid="error-boundary-fallback"
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 400,
            p: 3,
          }}
        >
          <Paper
            elevation={0}
            sx={{
              maxWidth: 480,
              width: '100%',
              textAlign: 'center',
              p: 4,
              border: 1,
              borderColor: 'divider',
            }}
          >
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 80,
                height: 80,
                borderRadius: '50%',
                bgcolor: theme => alpha(theme.palette.error.main, 0.1),
                color: 'error.main',
                mx: 'auto',
                mb: 3,
              }}
            >
              <ErrorIcon sx={{ fontSize: 40 }} />
            </Box>

            <Typography variant="h5" fontWeight={600} gutterBottom>
              {title}
            </Typography>

            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              {description}
            </Typography>

            {import.meta.env.DEV && this.state.error && (
              <Box
                sx={{
                  mt: 2,
                  mb: 3,
                  p: 2,
                  bgcolor: 'grey.100',
                  borderRadius: 1,
                  textAlign: 'left',
                  overflow: 'auto',
                  maxHeight: 200,
                }}
              >
                <Typography
                  variant="caption"
                  component="pre"
                  sx={{
                    fontFamily: 'monospace',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    m: 0,
                    color: 'error.dark',
                  }}
                >
                  {this.state.error.toString()}
                  {this.state.errorInfo?.componentStack}
                </Typography>
              </Box>
            )}

            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              justifyContent="center"
            >
              <Button
                variant="contained"
                startIcon={<RefreshIcon />}
                onClick={this.handleRetry}
              >
                Tentar novamente
              </Button>
              {this.props.onReset && (
                <Button variant="outlined" onClick={this.handleReload}>
                  Recarregar página
                </Button>
              )}
            </Stack>
          </Paper>
        </Box>
      );
    }

    return this.props.children;
  }
}
