import React from 'react';
import { Add as AddIcon } from '@mui/icons-material';
import { QuickCreateColoredEntity } from './QuickCreateColoredEntity';

interface QuickCreateCategoryProps {
  open: boolean;
  type: 'PAYABLE' | 'RECEIVABLE';
  onClose: () => void;
  onCreated: (category: any) => void;
}

const PRESET_COLORS = [
  '#EF4444',
  '#F97316',
  '#F59E0B',
  '#10B981',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#6366F1',
];

export const QuickCreateCategory: React.FC<QuickCreateCategoryProps> = ({
  open,
  type,
  onClose,
  onCreated,
}) => (
  <QuickCreateColoredEntity
    open={open}
    endpoint="/categories"
    queryKey="categories"
    title="Nova Categoria"
    subtitle={type === 'PAYABLE' ? 'Contas a Pagar' : 'Contas a Receber'}
    nameLabel="Nome da categoria"
    colorLabel="Cor da categoria"
    submitLabel="Criar Categoria"
    successMessage="Categoria criada com sucesso!"
    errorMessage="Erro ao criar categoria"
    presetColors={PRESET_COLORS}
    accentPalette="primary"
    icon={<AddIcon sx={{ color: 'white', fontSize: 20 }} />}
    showDescription
    extraPayload={{ type }}
    onClose={onClose}
    onCreated={onCreated}
  />
);
