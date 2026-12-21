import React from 'react';
import AddIcon from '@mui/icons-material/Add';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { ENTITY_COLOR_PALETTE } from '../utils/entityColors';
import { QuickCreateColoredEntity } from './QuickCreateColoredEntity';

interface QuickCreateCategoryProps {
  open: boolean;
  type: 'PAYABLE' | 'RECEIVABLE';
  onClose: () => void;
  onCreated: (category: any) => void;
}

interface CategoryColorItem {
  color?: string | null;
}

export const QuickCreateCategory: React.FC<QuickCreateCategoryProps> = ({
  open,
  type,
  onClose,
  onCreated,
}) => {
  const { data: categories = [], isSuccess } = useQuery<CategoryColorItem[]>({
    queryKey: ['categories', 'ALL'],
    queryFn: async () => {
      const response = await api.get('/categories');
      return response.data;
    },
    enabled: open,
  });

  return (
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
      presetColors={ENTITY_COLOR_PALETTE}
      usedColors={categories.map(category => category.color)}
      isUsedColorsReady={isSuccess}
      accentPalette="primary"
      icon={<AddIcon sx={{ color: 'white', fontSize: 20 }} />}
      showDescription
      extraPayload={{ type }}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
};
