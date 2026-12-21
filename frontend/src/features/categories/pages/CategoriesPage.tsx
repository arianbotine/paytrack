import React, { useState } from 'react';
import {
  Box,
  Button,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Tooltip,
  Typography,
  ToggleButton,
  ToggleButtonGroup,
  CircularProgress,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import PayableIcon from '@mui/icons-material/AccountBalance';
import ReceivableIcon from '@mui/icons-material/RequestQuote';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '../../../lib/api';
import { PageHeader } from '../../../shared/components/PageHeader';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { useUIStore } from '../../../lib/stores/uiStore';
import {
  ENTITY_COLOR_PALETTE,
  pickLeastUsedColor,
} from '../../../shared/utils/entityColors';

const categorySchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório').max(100),
  description: z.string().max(500).optional(),
  type: z.enum(['PAYABLE', 'RECEIVABLE']),
  color: z.string().optional(),
});

type CategoryFormData = z.infer<typeof categorySchema>;

interface Category {
  id: string;
  name: string;
  description?: string;
  type: 'PAYABLE' | 'RECEIVABLE';
  color?: string;
  createdAt: string;
  _count?: {
    payables: number;
    receivables: number;
  };
}

type OrderByColumn = 'name' | 'type' | 'usage' | 'color';

interface SortableTableCellProps {
  column: OrderByColumn;
  children: React.ReactNode;
  orderBy: OrderByColumn;
  orderDirection: 'asc' | 'desc';
  onSort: (column: OrderByColumn) => void;
}

const SortableTableCell: React.FC<SortableTableCellProps> = ({
  column,
  children,
  orderBy,
  orderDirection,
  onSort,
}) => (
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

export const CategoriesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(
    null
  );
  const [typeFilter, setTypeFilter] = useState<
    'ALL' | 'PAYABLE' | 'RECEIVABLE'
  >('ALL');
  const [orderBy, setOrderBy] = useState<OrderByColumn>('name');
  const [orderDirection, setOrderDirection] = useState<'asc' | 'desc'>('asc');

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CategoryFormData>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: '',
      description: '',
      type: 'PAYABLE',
      color: ENTITY_COLOR_PALETTE[0],
    },
  });

  const { data: allCategories = [] } = useQuery<Category[]>({
    queryKey: ['categories', 'ALL'],
    queryFn: async () => {
      const response = await api.get('/categories');
      return response.data;
    },
  });

  const { data: categories = [], isLoading } = useQuery<Category[]>({
    queryKey: ['categories', typeFilter],
    queryFn: async () => {
      const params = typeFilter === 'ALL' ? {} : { type: typeFilter };
      const response = await api.get('/categories', { params });
      return response.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: CategoryFormData) => api.post('/categories', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      showNotification('Categoria criada com sucesso!', 'success');
      handleCloseDialog();
    },
    onError: (error: any) => {
      const message =
        error?.response?.data?.message || 'Erro ao criar categoria';
      showNotification(message, 'error');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Partial<CategoryFormData>;
    }) => api.patch(`/categories/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      showNotification('Categoria atualizada com sucesso!', 'success');
      handleCloseDialog();
    },
    onError: (error: any) => {
      const message =
        error?.response?.data?.message || 'Erro ao atualizar categoria';
      showNotification(message, 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/categories/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      showNotification('Categoria excluída com sucesso!', 'success');
      setDeleteDialogOpen(false);
      setSelectedCategory(null);
    },
    onError: (error: any) => {
      const message =
        error?.response?.data?.message || 'Erro ao excluir categoria';
      showNotification(message, 'error');
    },
  });

  const handleOpenDialog = (category?: Category) => {
    if (category) {
      setSelectedCategory(category);
      reset({
        name: category.name,
        description: category.description || '',
        type: category.type,
        color: category.color || ENTITY_COLOR_PALETTE[0],
      });
    } else {
      setSelectedCategory(null);
      reset({
        name: '',
        description: '',
        type: 'PAYABLE',
        color: pickLeastUsedColor(allCategories.map(item => item.color)),
      });
    }
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setSelectedCategory(null);
    reset();
  };

  const onSubmit = (data: CategoryFormData) => {
    const formData = { ...data, name: data.name.toUpperCase() };
    if (selectedCategory) {
      const updateData: Partial<CategoryFormData> = {
        name: formData.name,
        description: formData.description,
        color: formData.color,
      };

      // Allow type change only if category is not in use
      const isInUse =
        (selectedCategory._count?.payables || 0) +
          (selectedCategory._count?.receivables || 0) >
        0;
      if (!isInUse) {
        updateData.type = formData.type;
      }

      updateMutation.mutate({
        id: selectedCategory.id,
        data: updateData,
      });
    } else {
      createMutation.mutate(formData);
    }
  };

  const handleDelete = (category: Category) => {
    setSelectedCategory(category);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (selectedCategory) {
      deleteMutation.mutate(selectedCategory.id);
    }
  };

  const handleSort = (column: OrderByColumn) => {
    if (orderBy === column) {
      setOrderDirection(orderDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setOrderBy(column);
      setOrderDirection('asc');
    }
  };

  const sortedCategories = [...categories].sort((a, b) => {
    let compareValue = 0;

    if (orderBy === 'name') {
      compareValue = a.name.localeCompare(b.name);
    } else if (orderBy === 'type') {
      compareValue = a.type.localeCompare(b.type);
    } else if (orderBy === 'usage') {
      const aCount =
        a.type === 'PAYABLE'
          ? a._count?.payables || 0
          : a._count?.receivables || 0;
      const bCount =
        b.type === 'PAYABLE'
          ? b._count?.payables || 0
          : b._count?.receivables || 0;
      compareValue = aCount - bCount;
    } else if (orderBy === 'color') {
      compareValue = (a.color || '').localeCompare(b.color || '');
    }

    return orderDirection === 'asc' ? compareValue : -compareValue;
  });

  const getTypeChip = (type: 'PAYABLE' | 'RECEIVABLE') => {
    if (type === 'PAYABLE') {
      return (
        <Chip
          icon={<PayableIcon />}
          label="Contas a Pagar"
          color="error"
          size="small"
          variant="outlined"
        />
      );
    }
    return (
      <Chip
        icon={<ReceivableIcon />}
        label="Contas a Receber"
        color="success"
        size="small"
        variant="outlined"
      />
    );
  };

  return (
    <Box>
      <PageHeader
        title="Categorias"
        subtitle="Organize suas contas por categorias"
        action={{ label: 'Nova Categoria', onClick: () => handleOpenDialog() }}
      />

      <Box sx={{ mb: 3 }}>
        <ToggleButtonGroup
          value={typeFilter}
          exclusive
          onChange={(_, value) => value && setTypeFilter(value)}
          size="small"
        >
          <ToggleButton value="ALL">Todas</ToggleButton>
          <ToggleButton value="PAYABLE">Contas a Pagar</ToggleButton>
          <ToggleButton value="RECEIVABLE">Contas a Receber</ToggleButton>
        </ToggleButtonGroup>
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <SortableTableCell
                column="color"
                orderBy={orderBy}
                orderDirection={orderDirection}
                onSort={handleSort}
              >
                Cor
              </SortableTableCell>
              <SortableTableCell
                column="name"
                orderBy={orderBy}
                orderDirection={orderDirection}
                onSort={handleSort}
              >
                Nome
              </SortableTableCell>
              <TableCell>Descrição</TableCell>
              <SortableTableCell
                column="type"
                orderBy={orderBy}
                orderDirection={orderDirection}
                onSort={handleSort}
              >
                Tipo
              </SortableTableCell>
              <SortableTableCell
                column="usage"
                orderBy={orderBy}
                orderDirection={orderDirection}
                onSort={handleSort}
              >
                Uso
              </SortableTableCell>
              <TableCell align="right">Ações</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {(() => {
              if (isLoading) {
                return (
                  <TableRow>
                    <TableCell colSpan={6} align="center">
                      Carregando...
                    </TableCell>
                  </TableRow>
                );
              } else if (categories.length === 0) {
                return (
                  <TableRow>
                    <TableCell colSpan={6} align="center">
                      Nenhuma categoria encontrada
                    </TableCell>
                  </TableRow>
                );
              } else {
                return sortedCategories.map((category: Category) => {
                  let usageText = '-';
                  if (category._count) {
                    if (category.type === 'PAYABLE') {
                      usageText = `${category._count.payables} contas`;
                    } else {
                      usageText = `${category._count.receivables} contas`;
                    }
                  }

                  return (
                    <TableRow key={category.id} hover>
                      <TableCell>
                        <Box
                          sx={{
                            width: 24,
                            height: 24,
                            borderRadius: '50%',
                            backgroundColor:
                              category.color || ENTITY_COLOR_PALETTE[0],
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography fontWeight="medium">
                          {category.name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {category.description || '-'}
                        </Typography>
                      </TableCell>
                      <TableCell>{getTypeChip(category.type)}</TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {usageText}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Tooltip title="Editar">
                          <IconButton
                            size="small"
                            onClick={() => handleOpenDialog(category)}
                          >
                            <EditIcon />
                          </IconButton>
                        </Tooltip>
                        <Tooltip
                          title={
                            (category._count?.payables || 0) +
                              (category._count?.receivables || 0) >
                            0
                              ? 'Categoria não pode ser excluída pois está em uso'
                              : 'Excluir'
                          }
                        >
                          <span>
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleDelete(category)}
                              disabled={
                                (category._count?.payables || 0) +
                                  (category._count?.receivables || 0) >
                                0
                              }
                            >
                              <DeleteIcon />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                });
              }
            })()}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Create/Edit Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={handleCloseDialog}
        maxWidth="sm"
        fullWidth
      >
        <form onSubmit={handleSubmit(onSubmit)}>
          <DialogTitle>
            {selectedCategory ? 'Editar Categoria' : 'Nova Categoria'}
          </DialogTitle>
          <DialogContent>
            <Box
              sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}
            >
              <Controller
                name="name"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Nome"
                    fullWidth
                    error={!!errors.name}
                    helperText={errors.name?.message}
                  />
                )}
              />

              <Controller
                name="description"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Descrição"
                    fullWidth
                    multiline
                    rows={3}
                    error={!!errors.description}
                    helperText={errors.description?.message}
                  />
                )}
              />

              <Controller
                name="type"
                control={control}
                render={({ field }) => (
                  <FormControl fullWidth error={!!errors.type}>
                    <InputLabel>Tipo</InputLabel>
                    <Select
                      {...field}
                      label="Tipo"
                      disabled={
                        !!selectedCategory &&
                        (selectedCategory._count?.payables || 0) +
                          (selectedCategory._count?.receivables || 0) >
                          0
                      }
                    >
                      <MenuItem value="PAYABLE">Contas a Pagar</MenuItem>
                      <MenuItem value="RECEIVABLE">Contas a Receber</MenuItem>
                    </Select>
                    {selectedCategory &&
                      (selectedCategory._count?.payables || 0) +
                        (selectedCategory._count?.receivables || 0) >
                        0 && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ mt: 0.5 }}
                        >
                          O tipo não pode ser alterado pois a categoria está em
                          uso
                        </Typography>
                      )}
                  </FormControl>
                )}
              />

              <Controller
                name="color"
                control={control}
                render={({ field }) => (
                  <Box>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      gutterBottom
                    >
                      Cor
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      {ENTITY_COLOR_PALETTE.map(color => (
                        <Box
                          key={color}
                          onClick={() => field.onChange(color)}
                          sx={{
                            width: 32,
                            height: 32,
                            borderRadius: '50%',
                            backgroundColor: color,
                            cursor: 'pointer',
                            border:
                              field.value?.toUpperCase() === color
                                ? '3px solid #000'
                                : '3px solid transparent',
                            '&:hover': {
                              transform: 'scale(1.1)',
                            },
                            transition: 'all 0.2s',
                          }}
                        />
                      ))}
                    </Box>
                  </Box>
                )}
              />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button
              onClick={handleCloseDialog}
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={createMutation.isPending || updateMutation.isPending}
              startIcon={
                createMutation.isPending || updateMutation.isPending ? (
                  <CircularProgress size={16} />
                ) : null
              }
            >
              {selectedCategory ? 'Salvar' : 'Criar'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteDialogOpen}
        title="Excluir Categoria"
        message={`Tem certeza que deseja excluir a categoria "${selectedCategory?.name}"? Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false);
          setSelectedCategory(null);
        }}
        isLoading={deleteMutation.isPending}
      />
    </Box>
  );
};
