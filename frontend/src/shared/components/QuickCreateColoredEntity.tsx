import React, { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Box,
  Typography,
  Grid,
  CircularProgress,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { motion, AnimatePresence } from 'framer-motion';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useUIStore } from '../../lib/stores/uiStore';
import {
  ENTITY_COLOR_PALETTE,
  pickLeastUsedColor,
} from '../utils/entityColors';

interface QuickCreateColoredEntityProps {
  open: boolean;
  endpoint: string;
  queryKey: string;
  title: string;
  subtitle: string;
  nameLabel: string;
  namePlaceholder?: string;
  colorLabel: string;
  submitLabel: string;
  successMessage: string;
  errorMessage: string;
  presetColors?: readonly string[];
  usedColors?: readonly (string | null | undefined)[];
  isUsedColorsReady?: boolean;
  accentPalette: 'primary' | 'success';
  icon: React.ReactNode;
  selectedSwatchIcon?: React.ReactNode;
  swatchRadius?: string;
  showDescription?: boolean;
  extraPayload?: Record<string, unknown>;
  onClose: () => void;
  onCreated: (entity: any) => void;
}

export const QuickCreateColoredEntity: React.FC<
  QuickCreateColoredEntityProps
> = ({
  open,
  endpoint,
  queryKey,
  title,
  subtitle,
  nameLabel,
  namePlaceholder,
  colorLabel,
  submitLabel,
  successMessage,
  errorMessage,
  presetColors = ENTITY_COLOR_PALETTE,
  usedColors = [],
  isUsedColorsReady = true,
  accentPalette,
  icon,
  selectedSwatchIcon,
  swatchRadius = '50%',
  showDescription = false,
  extraPayload,
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState('');
  const [selectedColor, setSelectedColor] = useState<string>(
    presetColors[0] ?? ENTITY_COLOR_PALETTE[0]
  );
  const [description, setDescription] = useState('');
  const prevOpenRef = useRef(false);
  const hasUserSelectedColorRef = useRef(false);
  const hasAppliedReadyColorsRef = useRef(false);
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  useEffect(() => {
    const justOpened = !prevOpenRef.current && open;
    prevOpenRef.current = open;

    if (!open) {
      hasUserSelectedColorRef.current = false;
      hasAppliedReadyColorsRef.current = false;
      return;
    }

    if (justOpened) {
      hasUserSelectedColorRef.current = false;
      hasAppliedReadyColorsRef.current = isUsedColorsReady;
      setSelectedColor(pickLeastUsedColor(usedColors, presetColors));
      return;
    }

    if (
      isUsedColorsReady &&
      !hasAppliedReadyColorsRef.current &&
      !hasUserSelectedColorRef.current
    ) {
      hasAppliedReadyColorsRef.current = true;
      setSelectedColor(pickLeastUsedColor(usedColors, presetColors));
    }
  }, [open, isUsedColorsReady, usedColors, presetColors]);

  const handleClose = () => {
    setName('');
    setDescription('');
    hasUserSelectedColorRef.current = false;
    hasAppliedReadyColorsRef.current = false;
    onClose();
  };

  const createMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => api.post(endpoint, data),
    onSuccess: response => {
      queryClient.invalidateQueries({ queryKey: [queryKey] });
      showNotification(successMessage, 'success');
      onCreated(response.data);
      handleClose();
    },
    onError: (error: any) => {
      const message = error?.response?.data?.message || errorMessage;
      showNotification(message, 'error');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    createMutation.mutate({
      name: name.trim(),
      color: selectedColor,
      ...(showDescription
        ? { description: description.trim() || undefined }
        : {}),
      ...extraPayload,
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <Dialog
          open={open}
          onClose={handleClose}
          maxWidth="xs"
          fullWidth
          PaperProps={
            {
              component: motion.div,
              initial: { opacity: 0, scale: 0.9, y: -20 },
              animate: { opacity: 1, scale: 1, y: 0 },
              exit: { opacity: 0, scale: 0.9, y: -20 },
              transition: { duration: 0.2 },
            } as Record<string, unknown>
          }
        >
          <form onSubmit={handleSubmit}>
            <DialogTitle
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                pb: 1,
              }}
            >
              <Box
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: theme =>
                    `linear-gradient(135deg, ${theme.palette[accentPalette].main}, ${theme.palette[accentPalette].dark})`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {icon}
              </Box>
              <Box>
                <Typography variant="h6" fontWeight={600}>
                  {title}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {subtitle}
                </Typography>
              </Box>
            </DialogTitle>

            <DialogContent sx={{ pt: 2 }}>
              <TextField
                autoFocus
                label={nameLabel}
                placeholder={namePlaceholder}
                fullWidth
                value={name}
                onChange={e => setName(e.target.value)}
                required
                disabled={createMutation.isPending}
                sx={{ mb: showDescription ? 2 : 3 }}
              />

              {showDescription && (
                <TextField
                  label="Descrição (opcional)"
                  fullWidth
                  multiline
                  rows={2}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  disabled={createMutation.isPending}
                  sx={{ mb: 2 }}
                />
              )}

              <Box>
                <Typography
                  variant="subtitle2"
                  color="text.secondary"
                  gutterBottom
                >
                  {colorLabel}
                </Typography>
                <Grid container spacing={1}>
                  {presetColors.map(color => (
                    <Grid item key={color}>
                      <Box
                        onClick={() => {
                          hasUserSelectedColorRef.current = true;
                          setSelectedColor(color);
                        }}
                        sx={{
                          width: 40,
                          height: 40,
                          borderRadius: swatchRadius,
                          backgroundColor: color,
                          cursor: 'pointer',
                          border: 3,
                          borderColor:
                            selectedColor === color
                              ? 'primary.main'
                              : 'transparent',
                          transition: 'all 0.2s',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          '&:hover': {
                            transform: 'scale(1.1)',
                            boxShadow: 2,
                          },
                        }}
                      >
                        {selectedColor === color && selectedSwatchIcon}
                      </Box>
                    </Grid>
                  ))}
                </Grid>
              </Box>
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button
                onClick={handleClose}
                disabled={createMutation.isPending}
                color="inherit"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="contained"
                disabled={!name.trim() || createMutation.isPending}
                startIcon={
                  createMutation.isPending ? (
                    <CircularProgress size={16} />
                  ) : (
                    <AddIcon />
                  )
                }
              >
                {submitLabel}
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )}
    </AnimatePresence>
  );
};
