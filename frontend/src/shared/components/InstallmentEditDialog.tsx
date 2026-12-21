import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Grid,
  Autocomplete,
  Chip,
  useMediaQuery,
  useTheme,
  Typography,
  Alert,
  IconButton,
  Tooltip,
  Tab,
  Tabs,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CurrencyField } from './CurrencyField';
import { QuickCreateTag } from './QuickCreateTag';
import { ConfirmDialog } from './ConfirmDialog';
import { toLocalDateInput } from '../utils/dateUtils';

export const editInstallmentSchema = z.object({
  amount: z.coerce.number().positive('Valor deve ser positivo').optional(),
  dueDate: z.string().optional(),
  notes: z.string().optional(),
  tagIds: z.array(z.string()).optional(),
});

export type EditInstallmentFormData = z.infer<typeof editInstallmentSchema>;

export interface InstallmentEditTag {
  id: string;
  name: string;
  color?: string | null;
}

export interface InstallmentEditTarget {
  installmentNumber: number;
  totalInstallments: number;
  amount: number;
  dueDate: string;
  notes?: string | null;
  tags?: Array<{ tag: { id: string } }>;
}

interface InstallmentEditDialogProps {
  open: boolean;
  installment: InstallmentEditTarget | null;
  subtitle: string;
  canEditAmountAndDate: boolean;
  lockedAlertMessage: string;
  tags: InstallmentEditTag[];
  isSubmitting: boolean;
  maxWidth?: 'sm' | 'md';
  onSubmit: (data: EditInstallmentFormData) => void;
  onClose: () => void;
  secondaryTab?: {
    label: string;
    content: React.ReactNode;
  };
  children?: React.ReactNode;
}

export const InstallmentEditDialog: React.FC<InstallmentEditDialogProps> = ({
  open,
  installment,
  subtitle,
  canEditAmountAndDate,
  lockedAlertMessage,
  tags,
  isSubmitting,
  maxWidth = 'sm',
  onSubmit,
  onClose,
  secondaryTab,
  children,
}) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('md'));
  const [quickTagOpen, setQuickTagOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(0);

  const {
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm<EditInstallmentFormData>({
    resolver: zodResolver(editInstallmentSchema),
    defaultValues: {
      amount: installment?.amount || 0,
      dueDate: installment ? toLocalDateInput(installment.dueDate) : '',
      notes: installment?.notes || '',
      tagIds: installment?.tags?.map(t => t.tag.id) || [],
    },
  });

  useEffect(() => {
    if (installment) {
      reset({
        amount: installment.amount,
        dueDate: toLocalDateInput(installment.dueDate),
        notes: installment.notes || '',
        tagIds: installment.tags?.map(t => t.tag.id) || [],
      });
      setActiveTab(0);
    }
  }, [installment, reset]);

  const handleRequestClose = () => {
    if (isSubmitting) return;
    if (isDirty) {
      setDiscardConfirmOpen(true);
      return;
    }
    onClose();
  };

  if (!installment) return null;

  return (
    <>
      <Dialog
        open={open}
        onClose={handleRequestClose}
        maxWidth={maxWidth}
        fullWidth
        fullScreen={fullScreen}
        PaperProps={{
          sx: fullScreen
            ? { height: '100dvh', maxHeight: '100dvh' }
            : undefined,
        }}
      >
        <form
          onSubmit={handleSubmit(onSubmit)}
          style={
            fullScreen
              ? {
                  display: 'flex',
                  flexDirection: 'column',
                  height: '100%',
                  minHeight: 0,
                }
              : undefined
          }
        >
          <DialogTitle
            sx={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 1,
              ...(fullScreen
                ? {
                    borderBottom: 1,
                    borderColor: 'divider',
                    px: 2,
                    py: 1.5,
                  }
                : {}),
            }}
          >
            <Box minWidth={0}>
              <Typography variant="h6" component="span" fontWeight={600}>
                Editar Parcela {installment.installmentNumber}/
                {installment.totalInstallments}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {subtitle}
              </Typography>
            </Box>
            <IconButton
              onClick={handleRequestClose}
              aria-label="Fechar"
              edge="end"
              sx={{ minWidth: 44, minHeight: 44 }}
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent
            dividers={!fullScreen}
            sx={
              fullScreen
                ? { flex: 1, overflowY: 'auto', px: 2, py: 2 }
                : undefined
            }
          >
            {secondaryTab && (
              <Tabs
                value={activeTab}
                onChange={(_, nextValue: number) => setActiveTab(nextValue)}
                sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}
              >
                <Tab label="Dados da Parcela" />
                <Tab label={secondaryTab.label} />
              </Tabs>
            )}

            {secondaryTab && activeTab === 1 ? (
              <Grid container spacing={2}>
                {secondaryTab.content}
              </Grid>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {!canEditAmountAndDate && (
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    {lockedAlertMessage}
                  </Alert>
                )}

                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <Controller
                      name="amount"
                      control={control}
                      render={({ field }) => (
                        <CurrencyField
                          label="Valor"
                          fullWidth
                          value={field.value || 0}
                          onChange={field.onChange}
                          error={!!errors.amount}
                          helperText={errors.amount?.message}
                          disabled={!canEditAmountAndDate || isSubmitting}
                          required
                        />
                      )}
                    />
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Controller
                      name="dueDate"
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          label="Data de Vencimento"
                          type="date"
                          fullWidth
                          InputLabelProps={{ shrink: true }}
                          error={!!errors.dueDate}
                          helperText={errors.dueDate?.message}
                          disabled={!canEditAmountAndDate || isSubmitting}
                          required
                        />
                      )}
                    />
                  </Grid>

                  <Grid item xs={12}>
                    <Box
                      sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}
                    >
                      <Controller
                        name="tagIds"
                        control={control}
                        render={({ field }) => (
                          <Autocomplete
                            multiple
                            options={tags}
                            getOptionLabel={option => option.name}
                            value={tags.filter(tag =>
                              field.value?.includes(tag.id)
                            )}
                            onChange={(_, newValue) => {
                              field.onChange(newValue.map(tag => tag.id));
                            }}
                            disabled={isSubmitting}
                            renderInput={params => (
                              <TextField
                                {...params}
                                label="Tags"
                                placeholder="Selecione tags"
                                error={!!errors.tagIds}
                                helperText={errors.tagIds?.message}
                              />
                            )}
                            renderTags={(value, getTagProps) =>
                              value.map((option, index) => (
                                <Chip
                                  {...getTagProps({ index })}
                                  key={option.id}
                                  label={option.name}
                                  size="small"
                                  sx={{
                                    bgcolor: option.color || '#e0e0e0',
                                    color: '#fff',
                                    '& .MuiChip-deleteIcon': {
                                      color: 'rgba(255, 255, 255, 0.7)',
                                      '&:hover': {
                                        color: '#fff',
                                      },
                                    },
                                  }}
                                />
                              ))
                            }
                            sx={{ flexGrow: 1 }}
                          />
                        )}
                      />
                      <Tooltip title="Criar nova tag" arrow>
                        <IconButton
                          onClick={() => setQuickTagOpen(true)}
                          disabled={isSubmitting}
                          sx={{
                            mt: 0.5,
                            color: 'primary.main',
                            backgroundColor: 'primary.lighter',
                            '&:hover': {
                              backgroundColor: 'primary.light',
                            },
                          }}
                        >
                          <AddIcon />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </Grid>

                  <Grid item xs={12}>
                    <Controller
                      name="notes"
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          label="Observações"
                          multiline
                          rows={3}
                          fullWidth
                          placeholder="Adicione observações sobre esta parcela"
                          error={!!errors.notes}
                          helperText={errors.notes?.message}
                          disabled={isSubmitting}
                        />
                      )}
                    />
                  </Grid>

                  {children}
                </Grid>
              </Box>
            )}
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
                    gap: 1,
                    '& .MuiButton-root': {
                      minHeight: 44,
                      flex: 1,
                    },
                  }
                : undefined
            }
          >
            {secondaryTab && activeTab === 1 ? (
              <Button onClick={handleRequestClose} disabled={isSubmitting}>
                Fechar
              </Button>
            ) : (
              <>
                <Button onClick={handleRequestClose} disabled={isSubmitting}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={isSubmitting}
                  sx={{ minWidth: 100 }}
                >
                  {isSubmitting ? 'Salvando...' : 'Salvar'}
                </Button>
              </>
            )}
          </DialogActions>
        </form>
      </Dialog>

      <QuickCreateTag
        open={quickTagOpen}
        onClose={() => setQuickTagOpen(false)}
        onCreated={tag => {
          const currentTags = watch('tagIds') || [];
          setValue('tagIds', [...currentTags, tag.id]);
        }}
      />

      <ConfirmDialog
        open={discardConfirmOpen}
        title="Descartar alterações?"
        message="Você possui alterações não salvas nesta parcela. Se fechar agora, os dados digitados serão perdidos."
        confirmLabel="Descartar"
        confirmColor="warning"
        cancelText="Continuar editando"
        onConfirm={() => {
          setDiscardConfirmOpen(false);
          onClose();
        }}
        onCancel={() => setDiscardConfirmOpen(false)}
      />
    </>
  );
};
