import React, { useId, useState } from 'react';
import {
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
} from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import HistoryIcon from '@mui/icons-material/History';
import DeleteIcon from '@mui/icons-material/Delete';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';

interface MobileOverflowActionsMenuProps {
  ariaLabel: string;
  editLabel: string;
  deleteLabel: string;
  editIcon: React.ReactNode;
  showEdit: boolean;
  showHistory: boolean;
  showDelete: boolean;
  calendarLabel?: string;
  calendarHelperText?: string;
  calendarDisabled?: boolean;
  calendarColor?: 'primary' | 'warning' | 'action';
  calendarIconVariant?: 'available' | 'busy';
  onAddCalendarReminder?: () => void;
  calendarRemoveLabel?: string;
  calendarRemoveHelperText?: string;
  onRemoveCalendarReminder?: () => void;
  onEdit?: () => void;
  onViewPayments?: () => void;
  onDelete?: () => void;
}

/**
 * Menu overflow compartilhado entre cards mobile de contas e parcelas.
 */
export const MobileOverflowActionsMenu: React.FC<
  MobileOverflowActionsMenuProps
> = ({
  ariaLabel,
  editLabel,
  deleteLabel,
  editIcon,
  showEdit,
  showHistory,
  showDelete,
  calendarLabel,
  calendarHelperText,
  calendarDisabled = false,
  calendarColor = 'primary',
  calendarIconVariant = 'available',
  onAddCalendarReminder,
  calendarRemoveLabel,
  calendarRemoveHelperText,
  onRemoveCalendarReminder,
  onEdit,
  onViewPayments,
  onDelete,
}) => {
  const menuId = useId();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl);

  const handleClose = () => {
    setAnchorEl(null);
  };

  return (
    <>
      <IconButton
        aria-label={ariaLabel}
        aria-controls={open ? menuId : undefined}
        aria-haspopup="menu"
        aria-expanded={open ? 'true' : undefined}
        onClick={event => setAnchorEl(event.currentTarget)}
        sx={{
          minWidth: 44,
          minHeight: 44,
          border: 1,
          borderColor: 'divider',
          borderRadius: 1.5,
          flexShrink: 0,
        }}
      >
        <MoreVertIcon fontSize="small" />
      </IconButton>

      <Menu
        id={menuId}
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {showEdit && onEdit && (
          <MenuItem
            sx={{ minHeight: 44 }}
            onClick={() => {
              handleClose();
              onEdit();
            }}
          >
            <ListItemIcon>{editIcon}</ListItemIcon>
            <ListItemText>{editLabel}</ListItemText>
          </MenuItem>
        )}

        {showHistory && onViewPayments && (
          <MenuItem
            sx={{ minHeight: 44 }}
            onClick={() => {
              handleClose();
              onViewPayments();
            }}
          >
            <ListItemIcon>
              <HistoryIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Ver histórico</ListItemText>
          </MenuItem>
        )}

        {(onAddCalendarReminder || (calendarDisabled && calendarLabel)) && (
          <MenuItem
            disabled={calendarDisabled}
            sx={{
              minHeight: 44,
              alignItems: calendarHelperText ? 'flex-start' : 'center',
              py: calendarHelperText ? 1 : undefined,
              '&.Mui-disabled': {
                opacity: 0.72,
              },
            }}
            onClick={() => {
              if (calendarDisabled || !onAddCalendarReminder) return;
              handleClose();
              onAddCalendarReminder();
            }}
          >
            <ListItemIcon sx={{ mt: calendarHelperText ? 0.25 : 0 }}>
              {calendarIconVariant === 'busy' ? (
                <EventBusyIcon
                  fontSize="small"
                  color={calendarColor === 'warning' ? 'warning' : 'action'}
                />
              ) : (
                <EventAvailableIcon fontSize="small" color={calendarColor} />
              )}
            </ListItemIcon>
            <ListItemText
              primary={calendarLabel || 'Adicionar ao Google Calendar'}
              secondary={calendarHelperText}
              secondaryTypographyProps={{
                variant: 'caption',
                sx: { whiteSpace: 'normal', lineHeight: 1.35 },
              }}
            />
          </MenuItem>
        )}

        {onRemoveCalendarReminder && (
          <MenuItem
            sx={{
              minHeight: 44,
              alignItems: calendarRemoveHelperText ? 'flex-start' : 'center',
              py: calendarRemoveHelperText ? 1 : undefined,
            }}
            onClick={() => {
              handleClose();
              onRemoveCalendarReminder();
            }}
          >
            <ListItemIcon sx={{ mt: calendarRemoveHelperText ? 0.25 : 0 }}>
              <EventBusyIcon fontSize="small" color="warning" />
            </ListItemIcon>
            <ListItemText
              primary={calendarRemoveLabel || 'Remover do Google Calendar'}
              secondary={calendarRemoveHelperText}
              secondaryTypographyProps={{
                variant: 'caption',
                sx: { whiteSpace: 'normal', lineHeight: 1.35 },
              }}
            />
          </MenuItem>
        )}

        {showDelete &&
          (showEdit ||
            showHistory ||
            Boolean(onAddCalendarReminder) ||
            Boolean(onRemoveCalendarReminder) ||
            Boolean(calendarDisabled && calendarLabel)) && <Divider />}

        {showDelete && onDelete && (
          <MenuItem
            sx={{ minHeight: 44, color: 'error.main' }}
            onClick={() => {
              handleClose();
              onDelete();
            }}
          >
            <ListItemIcon sx={{ color: 'inherit' }}>
              <DeleteIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{deleteLabel}</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  );
};
