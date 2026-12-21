import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Stack,
  useMediaQuery,
  useTheme,
  IconButton,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { PaymentHistoryTimeline } from './PaymentHistoryTimeline';
import type { PaymentHistoryItem } from '../../features/payments/types';

interface PaymentHistoryDialogProps {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  accountType: 'payable' | 'receivable';
  accountData: {
    id: string;
    amount: number;
    paidAmount: number;
    entityName: string;
    status: string;
  } | null;
  payments: PaymentHistoryItem[];
  isLoading?: boolean;
  onAddPayment?: () => void;
}

export const PaymentHistoryDialog = ({
  open,
  onClose,
  onExited,
  accountType,
  accountData,
  payments,
  isLoading = false,
  onAddPayment,
}: PaymentHistoryDialogProps) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('md'));

  if (!accountData) return null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      TransitionProps={{ onExited }}
      maxWidth="md"
      fullWidth
      fullScreen={fullScreen}
      PaperProps={{
        sx: fullScreen
          ? {
              borderRadius: 0,
              height: '100dvh',
              maxHeight: '100dvh',
            }
          : {
              borderRadius: 2,
            },
      }}
    >
      <DialogTitle
        sx={
          fullScreen
            ? {
                borderBottom: 1,
                borderColor: 'divider',
                px: 2,
                py: 1.5,
              }
            : undefined
        }
      >
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          spacing={1}
        >
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="h6" fontWeight={600} noWrap>
              {accountType === 'payable' ? 'Pagamentos' : 'Recebimentos'}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {accountData.entityName}
            </Typography>
          </Box>
          <IconButton
            onClick={onClose}
            aria-label="Fechar"
            edge="end"
            sx={{ minWidth: 44, minHeight: 44 }}
          >
            <CloseIcon />
          </IconButton>
        </Stack>
      </DialogTitle>

      <DialogContent
        dividers={!fullScreen}
        sx={{
          px: { xs: 1.5, sm: 3 },
          py: { xs: 1.5, sm: 2.5 },
          ...(fullScreen ? { flex: 1, overflowY: 'auto' } : {}),
        }}
      >
        <PaymentHistoryTimeline
          accountType={accountType}
          totalAmount={accountData.amount}
          paidAmount={accountData.paidAmount}
          payments={payments}
          isLoading={isLoading}
          onAddPayment={onAddPayment}
          entityName={accountData.entityName}
          collapsible={false}
        />
      </DialogContent>

      <DialogActions
        sx={
          fullScreen
            ? {
                borderTop: 1,
                borderColor: 'divider',
                px: 2,
                pt: 1.5,
                pb: 'max(16px, env(safe-area-inset-bottom))',
                '& .MuiButton-root': {
                  minHeight: 44,
                  width: '100%',
                },
              }
            : { px: 3, pb: 2 }
        }
      >
        <Button onClick={onClose} variant={fullScreen ? 'outlined' : 'text'}>
          Fechar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
