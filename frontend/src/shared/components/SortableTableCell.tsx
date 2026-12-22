import React from 'react';
import { Box, TableCell } from '@mui/material';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';

interface SortableTableCellProps<TColumn extends string> {
  column: TColumn;
  children: React.ReactNode;
  orderBy: TColumn;
  orderDirection: 'asc' | 'desc';
  onSort: (column: TColumn) => void;
}

/**
 * Célula de cabeçalho clicável com indicador visual de ordenação ascendente/descendente.
 */
export function SortableTableCell<TColumn extends string>({
  column,
  children,
  orderBy,
  orderDirection,
  onSort,
}: Readonly<SortableTableCellProps<TColumn>>) {
  return (
    <TableCell
      onClick={() => onSort(column)}
      sx={{
        cursor: 'pointer',
        userSelect: 'none',
        '&:hover': {
          backgroundColor: 'action.hover',
        },
        fontWeight: orderBy === column ? 600 : 400,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
        {children}
        {orderBy === column &&
          (orderDirection === 'asc' ? (
            <ArrowUpwardIcon fontSize="small" />
          ) : (
            <ArrowDownwardIcon fontSize="small" />
          ))}
      </Box>
    </TableCell>
  );
}
