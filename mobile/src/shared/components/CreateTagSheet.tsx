import React from 'react';
import { Alert } from 'react-native';
import { CreateColoredEntitySheet } from './CreateColoredEntitySheet';
import { useCreateTag } from '../../features/tags/use-create-tag';
import type { Tag } from '@lib/types';

interface CreateTagSheetProps {
  visible: boolean;
  initialName?: string;
  onClose: () => void;
  onCreated: (tag: Tag) => void;
}

export function CreateTagSheet({
  visible,
  initialName = '',
  onClose,
  onCreated,
}: CreateTagSheetProps) {
  const { mutate, isPending } = useCreateTag();

  const handleSubmit = (name: string, color: string) => {
    mutate(
      { name, color },
      {
        onSuccess: tag => {
          onCreated(tag);
          onClose();
        },
        onError: () => {
          Alert.alert('Erro', 'Não foi possível criar a tag. Tente novamente.');
        },
      }
    );
  };

  return (
    <CreateColoredEntitySheet
      visible={visible}
      initialName={initialName}
      snapPoint="60%"
      icon="label-outline"
      title="Nova Tag"
      placeholder="Ex: Urgente, Recorrente..."
      maxLength={50}
      submitLabel="Criar Tag"
      pendingLabel="Criando..."
      isPending={isPending}
      onSubmit={handleSubmit}
      onClose={onClose}
    />
  );
}
