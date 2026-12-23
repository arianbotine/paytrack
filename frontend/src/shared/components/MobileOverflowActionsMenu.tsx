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

interface MobileOverflowActionsMenuProps {
  ariaLabel: string;
  editLabel: string;
  deleteLabel: string;
  editIcon: React.ReactNode;
  showEdit: boolean;
  showHistory: boolean;
  showDelete: boolean;
  calendarLabel?: string;
  onAddCalendarReminder?: () => void;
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
  onAddCalendarReminder,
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

        {onAddCalendarReminder && (
          <MenuItem
            sx={{ minHeight: 44 }}
            onClick={() => {
              handleClose();
              onAddCalendarReminder();
            }}
          >
            <ListItemIcon>
              <EventAvailableIcon fontSize="small" color="primary" />
            </ListItemIcon>
            <ListItemText>
              {calendarLabel || 'Adicionar ao Google Calendar'}
            </ListItemText>
          </MenuItem>
        )}

        {showDelete && (showEdit || showHistory || Boolean(onAddCalendarReminder)) && <Divider />}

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
