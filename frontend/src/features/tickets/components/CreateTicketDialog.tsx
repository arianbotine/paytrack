import { useState, type FormEvent } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CheckBoxOutlineBlank from '@mui/icons-material/CheckBoxOutlineBlank';
import CheckBox from '@mui/icons-material/CheckBox';
import Close from '@mui/icons-material/Close';
import { useAuthStore } from '@/lib/stores/authStore';
import { useCreateTicket } from '../hooks/useTickets';
import {
  TICKET_MENU_OPTIONS,
  TICKET_TYPE_DESCRIPTIONS,
  TICKET_TYPE_LABELS,
  type SupportTicketType,
  type TicketDetail,
  type TicketMenuOption,
} from '../types';

const TICKET_TYPES: SupportTicketType[] = ['BUG', 'IMPROVEMENT', 'FEEDBACK'];

interface CreateTicketDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (ticket: TicketDetail) => void;
}

export function CreateTicketDialog({
  open,
  onClose,
  onCreated,
}: Readonly<CreateTicketDialogProps>) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('md'));
  const currentOrgName = useAuthStore(
    state => state.user?.currentOrganization?.name
  );
  const createTicket = useCreateTicket();

  const [type, setType] = useState<SupportTicketType>('BUG');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [selectedMenus, setSelectedMenus] = useState<TicketMenuOption[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleClose = () => {
    if (createTicket.isPending) return;
    setErrorMessage(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedSubject = subject.trim();
    const trimmedDescription = description.trim();

    if (!trimmedSubject || !trimmedDescription) {
      setErrorMessage('Preencha o assunto e a descrição do ticket.');
      return;
    }

    setErrorMessage(null);

    try {
      const created = await createTicket.mutateAsync({
        type,
        subject: trimmedSubject,
        description: trimmedDescription,
        relatedMenus: selectedMenus.map(menu => menu.key),
      });
      setSubject('');
      setDescription('');
      setSelectedMenus([]);
      setType('BUG');
      onCreated(created);
    } catch (error: any) {
      const apiMessage = error?.response?.data?.message;
      setErrorMessage(
        Array.isArray(apiMessage)
          ? apiMessage.join(' ')
          : apiMessage || 'Não foi possível abrir o ticket. Tente novamente.'
      );
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullScreen={fullScreen}
      fullWidth
      maxWidth="sm"
      PaperProps={{
        component: 'form',
        onSubmit: handleSubmit,
        sx: fullScreen
          ? { borderRadius: 0, display: 'flex', flexDirection: 'column' }
          : { borderRadius: 3 },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: 1,
          borderColor: 'divider',
          py: 1.5,
          px: { xs: 2, sm: 3 },
        }}
      >
        <Typography variant="h6" component="span" fontWeight={700}>
          Novo Ticket
        </Typography>
        <IconButton
          onClick={handleClose}
          aria-label="Fechar diálogo"
          edge="end"
          sx={{ minWidth: 44, minHeight: 44 }}
        >
          <Close />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ flex: 1, overflowY: 'auto', p: { xs: 2, sm: 3 } }}>
        <Stack spacing={2.5} sx={{ mt: 0.5 }}>
          {errorMessage && <Alert severity="error">{errorMessage}</Alert>}

          <Box>
            <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
              Tipo de solicitação
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {TICKET_TYPES.map(item => (
                <Chip
                  key={item}
                  label={TICKET_TYPE_LABELS[item]}
                  color={type === item ? 'primary' : 'default'}
                  variant={type === item ? 'filled' : 'outlined'}
                  onClick={() => setType(item)}
                  sx={{ minHeight: 44, px: 1.5, fontWeight: 600 }}
                />
              ))}
            </Stack>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ mt: 0.75, display: 'block' }}
            >
              {TICKET_TYPE_DESCRIPTIONS[type]}
            </Typography>
          </Box>

          <TextField
            label="Assunto"
            placeholder="Resumo objetivo da solicitação"
            value={subject}
            onChange={e => setSubject(e.target.value)}
            required
            fullWidth
            inputProps={{ maxLength: 160 }}
            sx={{
              '& .MuiInputBase-input': {
                fontSize: { xs: '16px', md: '0.95rem' },
              },
            }}
          />

          <TextField
            label="Descrição"
            placeholder="Descreva o que aconteceu, os passos para reproduzir ou sua sugestão"
            value={description}
            onChange={e => setDescription(e.target.value)}
            required
            fullWidth
            multiline
            minRows={5}
            inputProps={{ maxLength: 5000 }}
            helperText="Canal exclusivo em texto. O protocolo segue até 4 etapas (Abertura, Resposta, Réplica e Tréplica)."
            sx={{
              '& .MuiInputBase-input': {
                fontSize: { xs: '16px', md: '0.95rem' },
              },
            }}
          />

          <Autocomplete
            multiple
            disableCloseOnSelect
            options={TICKET_MENU_OPTIONS}
            groupBy={option => option.group}
            getOptionLabel={option => option.label}
            isOptionEqualToValue={(option, value) => option.key === value.key}
            value={selectedMenus}
            onChange={(_, next) => setSelectedMenus(next)}
            noOptionsText="Nenhum menu encontrado"
            renderOption={(props, option, { selected }) => {
              const { key, ...rest } = props;
              return (
                <li key={key} {...rest} style={{ minHeight: 44 }}>
                  <Checkbox
                    icon={<CheckBoxOutlineBlank fontSize="small" />}
                    checkedIcon={<CheckBox fontSize="small" />}
                    checked={selected}
                    sx={{ mr: 1, p: 0.5 }}
                  />
                  {option.label}
                </li>
              );
            }}
            renderTags={(tagValue, getTagProps) =>
              tagValue.map((option, index) => {
                const { key, ...tagProps } = getTagProps({ index });
                return (
                  <Chip
                    key={key}
                    label={option.label}
                    size="small"
                    {...tagProps}
                  />
                );
              })
            }
            renderInput={params => (
              <TextField
                {...params}
                label="Menus / áreas relacionadas (opcional)"
                placeholder={
                  selectedMenus.length === 0
                    ? 'Selecione um ou mais menus envolvidos'
                    : ''
                }
                helperText="Opcional. Ajuda o administrador a identificar rapidamente onde o caso ocorre."
                sx={{
                  '& .MuiInputBase-input': {
                    fontSize: { xs: '16px', md: '0.95rem' },
                  },
                }}
              />
            )}
          />

          {currentOrgName && (
            <Box
              sx={{
                p: 1.5,
                borderRadius: 2,
                bgcolor: 'action.hover',
                border: 1,
                borderColor: 'divider',
              }}
            >
              <Typography variant="caption" color="text.secondary" display="block">
                Organização de contexto vinculada automaticamente:
              </Typography>
              <Typography variant="caption" fontWeight={600}>
                {currentOrgName}
              </Typography>
            </Box>
          )}
        </Stack>
      </DialogContent>

      <DialogActions
        sx={{
          borderTop: 1,
          borderColor: 'divider',
          px: { xs: 2, sm: 3 },
          py: 1.5,
          pb: fullScreen
            ? 'max(12px, env(safe-area-inset-bottom))'
            : 1.5,
          gap: 1,
        }}
      >
        <Button
          onClick={handleClose}
          disabled={createTicket.isPending}
          sx={{ minHeight: 44 }}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={createTicket.isPending}
          sx={{ minHeight: 44 }}
        >
          {createTicket.isPending ? 'Enviando...' : 'Abrir ticket'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
