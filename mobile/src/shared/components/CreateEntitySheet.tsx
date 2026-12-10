import { useEffect } from 'react';
import { View, TextInput, Alert } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Text } from './Text';
import { Button } from './Button';
import { FormBottomSheet } from './FormBottomSheet';

const schema = z.object({
  name: z.string().min(1, 'Nome é obrigatório').max(200),
  document: z.string().max(20).optional().or(z.literal('')),
  email: z.string().email('E-mail inválido').optional().or(z.literal('')),
  phone: z.string().max(20).optional().or(z.literal('')),
});

type FormData = z.infer<typeof schema>;

export interface CreateEntityPayload {
  name: string;
  document?: string;
  email?: string;
  phone?: string;
}

export interface CreateEntitySheetProps<TEntity> {
  visible: boolean;
  initialName?: string;
  title: string;
  namePlaceholder: string;
  submitLabel: string;
  errorMessage: string;
  isPending: boolean;
  mutate: (
    payload: CreateEntityPayload,
    callbacks: {
      onSuccess: (entity: TEntity) => void;
      onError: () => void;
    }
  ) => void;
  onCreated: (entity: TEntity) => void;
  onClose: () => void;
}

export function CreateEntitySheet<TEntity>({
  visible,
  initialName = '',
  title,
  namePlaceholder,
  submitLabel,
  errorMessage,
  isPending,
  mutate,
  onCreated,
  onClose,
}: CreateEntitySheetProps<TEntity>) {
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: initialName, document: '', email: '', phone: '' },
  });

  useEffect(() => {
    if (visible) {
      reset({ name: initialName, document: '', email: '', phone: '' });
    }
  }, [visible, initialName, reset]);

  const onSubmit = (data: FormData) => {
    mutate(
      {
        name: data.name,
        document: data.document || undefined,
        email: data.email || undefined,
        phone: data.phone || undefined,
      },
      {
        onSuccess: entity => {
          onCreated(entity);
          onClose();
        },
        onError: () => {
          Alert.alert('Erro', errorMessage);
        },
      }
    );
  };

  return (
    <FormBottomSheet visible={visible} onClose={onClose} title={title}>
      {/* Nome */}
      <Text
        variant="label"
        weight="semibold"
        className="text-neutral-500 uppercase tracking-wider mb-2"
      >
        Nome *
      </Text>
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <TextInput
            className="bg-neutral-50 border border-neutral-200 rounded-xl px-4 py-3 text-base text-neutral-900 mb-1"
            placeholder={namePlaceholder}
            placeholderTextColor="#9E9E9E"
            value={field.value}
            onChangeText={field.onChange}
            autoCapitalize="words"
          />
        )}
      />
      {errors.name && (
        <Text variant="caption" className="text-danger-600 mb-3">
          {errors.name.message}
        </Text>
      )}

      {/* Documento */}
      <View className="mb-1 mt-3">
        <Text
          variant="label"
          weight="semibold"
          className="text-neutral-500 uppercase tracking-wider mb-2"
        >
          CPF / CNPJ
        </Text>
        <Controller
          control={control}
          name="document"
          render={({ field }) => (
            <TextInput
              className="bg-neutral-50 border border-neutral-200 rounded-xl px-4 py-3 text-base text-neutral-900"
              placeholder="Opcional"
              placeholderTextColor="#9E9E9E"
              value={field.value}
              onChangeText={field.onChange}
              keyboardType="numeric"
            />
          )}
        />
      </View>

      {/* Email */}
      <View className="mb-1 mt-3">
        <Text
          variant="label"
          weight="semibold"
          className="text-neutral-500 uppercase tracking-wider mb-2"
        >
          E-mail
        </Text>
        <Controller
          control={control}
          name="email"
          render={({ field }) => (
            <TextInput
              className="bg-neutral-50 border border-neutral-200 rounded-xl px-4 py-3 text-base text-neutral-900"
              placeholder="Opcional"
              placeholderTextColor="#9E9E9E"
              value={field.value}
              onChangeText={field.onChange}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          )}
        />
        {errors.email && (
          <Text variant="caption" className="text-danger-600 mt-1">
            {errors.email.message}
          </Text>
        )}
      </View>

      {/* Telefone */}
      <View className="mb-5 mt-3">
        <Text
          variant="label"
          weight="semibold"
          className="text-neutral-500 uppercase tracking-wider mb-2"
        >
          Telefone
        </Text>
        <Controller
          control={control}
          name="phone"
          render={({ field }) => (
            <TextInput
              className="bg-neutral-50 border border-neutral-200 rounded-xl px-4 py-3 text-base text-neutral-900"
              placeholder="Opcional"
              placeholderTextColor="#9E9E9E"
              value={field.value}
              onChangeText={field.onChange}
              keyboardType="phone-pad"
            />
          )}
        />
      </View>

      <Button
        label={isPending ? 'Salvando...' : submitLabel}
        variant="primary"
        size="lg"
        fullWidth
        loading={isPending}
        onPress={handleSubmit(onSubmit)}
      />
    </FormBottomSheet>
  );
}
