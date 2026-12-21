import React, { useMemo } from 'react';
import { Alert } from 'react-native';
import { CreateColoredEntitySheet } from '@shared/components/CreateColoredEntitySheet';
import { useAllCategories, useCreateCategory } from '../use-categories';
import type { Category, CategoryType } from '@lib/types';

interface CreateCategorySheetProps {
  visible: boolean;
  initialName?: string;
  type: CategoryType;
  onCreated: (category: Category) => void;
  onClose: () => void;
}

export function CreateCategorySheet({
  visible,
  initialName = '',
  type,
  onCreated,
  onClose,
}: CreateCategorySheetProps) {
  const { mutate, isPending } = useCreateCategory();
  const { data: allCategoriesResponse, isSuccess } = useAllCategories();
  const usedColors = useMemo(
    () => (allCategoriesResponse?.items ?? []).map(category => category.color),
    [allCategoriesResponse]
  );

  const handleSubmit = (name: string, color: string) => {
    mutate(
      { name, type, color },
      {
        onSuccess: category => {
          onCreated(category);
          onClose();
        },
        onError: () => {
          Alert.alert(
            'Erro',
            'Não foi possível criar a categoria. Tente novamente.'
          );
        },
      }
    );
  };

  return (
    <CreateColoredEntitySheet
      visible={visible}
      initialName={initialName}
      usedColors={usedColors}
      isUsedColorsReady={isSuccess}
      snapPoint="55%"
      icon="tag-outline"
      title="Nova Categoria"
      placeholder="Ex: Aluguel, Salário..."
      maxLength={100}
      submitLabel="Criar Categoria"
      pendingLabel="Salvando..."
      isPending={isPending}
      onSubmit={handleSubmit}
      onClose={onClose}
    />
  );
}
