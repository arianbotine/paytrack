import React from 'react';
import {
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  Box,
} from '@mui/material';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import AllInclusiveOutlinedIcon from '@mui/icons-material/AllInclusiveOutlined';
import type { CalendarReminderMethod } from '../services/integrationsService';

interface ReminderChannelToggleProps {
  value: CalendarReminderMethod;
  onChange: (next: CalendarReminderMethod) => void;
  disabled?: boolean;
  label?: string;
}

const CHANNEL_OPTIONS: Array<{
  value: CalendarReminderMethod;
  label: string;
  icon: React.ReactNode;
}> = [
  {
    value: 'POPUP',
    label: 'Notificação',
    icon: <NotificationsActiveOutlinedIcon fontSize="small" />,
  },
  {
    value: 'EMAIL',
    label: 'E-mail',
    icon: <EmailOutlinedIcon fontSize="small" />,
  },
  {
    value: 'BOTH',
    label: 'Ambos',
    icon: <AllInclusiveOutlinedIcon fontSize="small" />,
  },
];

/**
 * Seletor visual tocável para escolher o canal de alerta do Google Calendar
 * sem expor jargões técnicos como "popup".
 */
export const ReminderChannelToggle: React.FC<ReminderChannelToggleProps> = ({
  value,
  onChange,
  disabled = false,
  label = 'Como prefere ser avisado',
}) => {
  return (
    <Box>
      <Typography
        variant="body2"
        fontWeight={500}
        sx={{ mb: 0.75 }}
      >
        {label}
      </Typography>
      <ToggleButtonGroup
        exclusive
        fullWidth
        color="primary"
        value={value}
        disabled={disabled}
        onChange={(_, nextValue: CalendarReminderMethod | null) => {
          if (nextValue) {
            onChange(nextValue);
          }
        }}
        aria-label={label}
        sx={{
          '& .MuiToggleButton-root': {
            minHeight: 44,
            textTransform: 'none',
            fontWeight: 500,
            gap: 0.75,
            px: { xs: 1, sm: 2 },
            fontSize: { xs: '0.875rem', sm: '0.875rem' },
          },
        }}
      >
        {CHANNEL_OPTIONS.map(option => (
          <ToggleButton key={option.value} value={option.value}>
            {option.icon}
            {option.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Box>
  );
};
