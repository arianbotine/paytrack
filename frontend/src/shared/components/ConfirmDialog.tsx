import { useEffect, useState, type ReactNode } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  Box,
  Checkbox,
  CircularProgress,
  FormControlLabel,
} from '@mui/material';

export type ConfirmDialogColor = 'error' | 'warning' | 'primary';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  details?: ReactNode;
  requireAcknowledgeLabel?: string;
  confirmLabel?: string;
  loadingLabel?: string;
  confirmColor?: ConfirmDialogColor;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export function ConfirmDialog({
  open,
  title,
  message,
  details,
  requireAcknowledgeLabel,
  confirmLabel = 'Confirmar',
  loadingLabel,
  confirmColor = 'error',
  cancelText = 'Cancelar',
  onConfirm,
  onCancel,
  isLoading = false,
}: Readonly<ConfirmDialogProps>) {
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    if (!open) {
      setAcknowledged(false);
    }
  }, [open]);

  const confirmDisabled =
    isLoading || (Boolean(requireAcknowledgeLabel) && !acknowledged);

  return (
    <Dialog
      open={open}
      onClose={isLoading ? undefined : onCancel}
      maxWidth="xs"
      fullWidth
      data-testid="confirm-dialog"
    >
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{message}</DialogContentText>
        {details && <Box sx={{ mt: 2 }}>{details}</Box>}
        {requireAcknowledgeLabel && (
          <FormControlLabel
            sx={{ mt: 1.5, alignItems: 'flex-start' }}
            control={
              <Checkbox
                checked={acknowledged}
                onChange={event => setAcknowledged(event.target.checked)}
                disabled={isLoading}
                size="small"
                sx={{ pt: 0.25 }}
                data-testid="confirm-dialog-acknowledge"
              />
            }
            label={
              <Box component="span" sx={{ fontSize: '0.875rem' }}>
                {requireAcknowledgeLabel}
              </Box>
            }
          />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={isLoading}>
          {cancelText}
        </Button>
        <Button
          onClick={onConfirm}
          color={confirmColor}
          variant="contained"
          disabled={confirmDisabled}
          startIcon={
            isLoading ? <CircularProgress size={16} color="inherit" /> : null
          }
          data-testid="confirm-dialog-confirm"
        >
          {isLoading && loadingLabel ? loadingLabel : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
