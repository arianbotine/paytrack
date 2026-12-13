import React from 'react';
import { LocalOffer as TagIcon } from '@mui/icons-material';
import { QuickCreateColoredEntity } from './QuickCreateColoredEntity';

interface QuickCreateTagProps {
  open: boolean;
  onClose: () => void;
  onCreated: (tag: any) => void;
}

const PRESET_COLORS = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#84CC16',
];

export const QuickCreateTag: React.FC<QuickCreateTagProps> = ({
  open,
  onClose,
  onCreated,
}) => (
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
    presetColors={PRESET_COLORS}
    accentPalette="success"
    icon={<TagIcon sx={{ color: 'white', fontSize: 20 }} />}
    selectedSwatchIcon={<TagIcon sx={{ color: 'white', fontSize: 18 }} />}
    swatchRadius="8px"
    onClose={onClose}
    onCreated={onCreated}
  />
);
