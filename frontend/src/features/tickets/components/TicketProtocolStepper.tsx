import { Box, Step, StepLabel, Stepper, Typography } from '@mui/material';
import type { TicketEntry, SupportTicketStatus } from '../types';

interface TicketProtocolStepperProps {
  status: SupportTicketStatus;
  entries: TicketEntry[];
}

export function TicketProtocolStepper({
  status,
  entries,
}: Readonly<TicketProtocolStepperProps>) {
  const hasStage = (stage: TicketEntry['stage']) =>
    entries.some(entry => entry.stage === stage);

  const cancelledByUser = hasStage('USER_CANCELLATION');

  const closedOnFirstResponse =
    status === 'CLOSED' &&
    !cancelledByUser &&
    !hasStage('USER_REPLY') &&
    !hasStage('ADMIN_FINAL_RESPONSE');

  const steps = cancelledByUser
    ? [
        ...(hasStage('OPENING') ? [{ label: 'Abertura', completed: true }] : []),
        ...(hasStage('ADMIN_RESPONSE')
          ? [{ label: 'Resposta', completed: true }]
          : []),
        ...(hasStage('USER_REPLY')
          ? [{ label: 'Réplica', completed: true }]
          : []),
        { label: 'Encerrado pelo autor', completed: true },
      ]
    : closedOnFirstResponse
      ? [
          { label: 'Abertura', completed: true },
          { label: 'Resposta e decisão', completed: true },
        ]
      : [
          { label: 'Abertura', completed: hasStage('OPENING') },
          { label: 'Resposta', completed: hasStage('ADMIN_RESPONSE') },
          { label: 'Réplica', completed: hasStage('USER_REPLY') },
          { label: 'Tréplica', completed: hasStage('ADMIN_FINAL_RESPONSE') },
        ];

  const activeStep = (() => {
    if (status === 'CLOSED') return steps.length;
    if (status === 'OPEN') return 1;
    if (status === 'WAITING_USER_REPLY') return 2;
    return 3;
  })();

  return (
    <Box
      sx={{
        p: { xs: 1.5, sm: 2 },
        border: 1,
        borderColor: 'divider',
        borderRadius: 3,
        bgcolor: 'background.paper',
      }}
    >
      <Box
        sx={{
          display: { xs: 'flex', sm: 'none' },
          alignItems: 'center',
          justifyContent: 'space-between',
          mb: 1,
        }}
      >
        <Typography variant="caption" color="text.secondary" fontWeight={600}>
          Etapa do protocolo
        </Typography>
        <Typography variant="caption" fontWeight={600}>
          {Math.min(activeStep, steps.length)} de {steps.length}
        </Typography>
      </Box>
      <Stepper
        activeStep={activeStep}
        alternativeLabel
        sx={{
          '& .MuiStepLabel-label': {
            fontSize: { xs: '0.7rem', sm: '0.8rem' },
            mt: 0.5,
          },
        }}
      >
        {steps.map(step => (
          <Step key={step.label} completed={step.completed}>
            <StepLabel>{step.label}</StepLabel>
          </Step>
        ))}
      </Stepper>
    </Box>
  );
}
