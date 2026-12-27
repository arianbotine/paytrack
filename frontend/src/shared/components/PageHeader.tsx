import type { ReactNode } from 'react';
import { Box, Typography, Button } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';

interface PageHeaderAction {
  label: string;
  onClick: () => void;
  icon?: ReactNode;
  disabled?: boolean;
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: PageHeaderAction;
  secondaryAction?: PageHeaderAction;
}

export function PageHeader({
  title,
  subtitle,
  action,
  secondaryAction,
}: Readonly<PageHeaderProps>) {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 1.5,
        mb: 3,
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h4" fontWeight="bold">
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {(action || secondaryAction) && (
        <Box
          sx={{
            display: 'flex',
            gap: 1.5,
            flexWrap: 'wrap',
            width: { xs: '100%', sm: 'auto' },
          }}
        >
          {secondaryAction && (
            <Button
              variant="outlined"
              startIcon={secondaryAction.icon}
              onClick={secondaryAction.onClick}
              disabled={secondaryAction.disabled}
              sx={{
                flexShrink: 0,
                minHeight: { xs: 44, sm: 36 },
                width: { xs: '100%', sm: 'auto' },
              }}
            >
              {secondaryAction.label}
            </Button>
          )}
          {action && (
            <Button
              variant="contained"
              startIcon={action.icon ?? <AddIcon />}
              onClick={action.onClick}
              sx={{
                flexShrink: 0,
                minHeight: { xs: 44, sm: 36 },
                width: { xs: '100%', sm: 'auto' },
              }}
            >
              {action.label}
            </Button>
          )}
        </Box>
      )}
    </Box>
  );
}
