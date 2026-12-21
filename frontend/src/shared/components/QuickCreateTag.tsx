import React from 'react';
import TagIcon from '@mui/icons-material/LocalOffer';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { ENTITY_COLOR_PALETTE } from '../utils/entityColors';
import { QuickCreateColoredEntity } from './QuickCreateColoredEntity';

interface QuickCreateTagProps {
  open: boolean;
  onClose: () => void;
  onCreated: (tag: any) => void;
}

interface TagColorItem {
  color?: string | null;
}

export const QuickCreateTag: React.FC<QuickCreateTagProps> = ({
  open,
  onClose,
  onCreated,
}) => {
  const { data: tags = [], isSuccess } = useQuery<TagColorItem[]>({
    queryKey: ['tags'],
    queryFn: async () => {
      const response = await api.get('/tags');
      return response.data;
    },
    enabled: open,
  });

  return (
    <QuickCreateColoredEntity
      open={open}
      endpoint="/tags"
      queryKey="tags"
      title="Nova Tag"
      subtitle="Organize suas contas"
      nameLabel="Nome da tag"
      namePlaceholder="Ex: Urgente, Mensal, Recorrente..."
      colorLabel="Cor da tag"
      submitLabel="Criar Tag"
      successMessage="Tag criada com sucesso!"
      errorMessage="Erro ao criar tag"
      presetColors={ENTITY_COLOR_PALETTE}
      usedColors={tags.map(tag => tag.color)}
      isUsedColorsReady={isSuccess}
      accentPalette="success"
      icon={<TagIcon sx={{ color: 'white', fontSize: 20 }} />}
      selectedSwatchIcon={<TagIcon sx={{ color: 'white', fontSize: 18 }} />}
      swatchRadius="8px"
      onClose={onClose}
      onCreated={onCreated}
    />
  );
};
