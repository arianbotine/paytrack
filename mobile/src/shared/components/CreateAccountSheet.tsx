import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from 'react';
import { View, TextInput, TouchableOpacity, Alert } from 'react-native';
import {
  BottomSheetModal,
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from './Text';
import { CurrencyInput } from './CurrencyInput';
import { Button } from './Button';
import { CalendarPicker } from './CalendarPicker';
import { SearchablePickerSheet } from './SearchablePickerSheet';
import { TagPickerSheet } from './TagPickerSheet';
import { TagChip } from './TagChip';
import { CreateTagSheet } from './CreateTagSheet';
import { CreateCategorySheet } from '../../features/categories/components/CreateCategorySheet';
import { useCategories } from '../../features/categories/use-categories';
import { useTags } from '../../features/tags/use-tags';
import type { Category, Tag } from '@lib/types';

function todayIso(): string {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

function isoToDisplay(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const schema = z.object({
  amount: z
    .string()
    .min(1, 'Valor é obrigatório')
    .refine(
      v => Number.parseFloat(v.replace(',', '.')) > 0,
      'Informe um valor maior que zero'
    ),
  installmentCount: z.number().int().min(1).max(120),
  notes: z.string().max(500).optional().or(z.literal('')),
});

type FormData = z.infer<typeof schema>;

const QUICK_INSTALLMENTS = [1, 2, 3, 6, 12];

export interface AccountCounterpartyOption {
  id: string;
  name: string;
}

export interface CreateAccountSubmitPayload {
  counterpartyId: string;
  amount: number;
  firstDueDate: string;
  installmentCount: number;
  categoryId?: string;
  notes?: string;
  tagIds?: string[];
}

interface CreateAccountSheetProps {
  mode: 'payable' | 'receivable';
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  counterpartyItems: AccountCounterpartyOption[];
  counterpartyLoading: boolean;
  onCounterpartySearchChange: (search: string) => void;
  renderCreateCounterpartySheet: (props: {
    visible: boolean;
    initialName: string;
    onCreated: (item: AccountCounterpartyOption) => void;
    onClose: () => void;
  }) => React.ReactNode;
  isPending: boolean;
  onSubmitAccount: (
    payload: CreateAccountSubmitPayload,
    callbacks: { onSuccess: () => void; onError: () => void }
  ) => void;
}

const MODE_CONFIG = {
  payable: {
    title: 'Nova Conta a Pagar',
    headerBgClass: 'bg-danger-50',
    headerIcon: 'arrow-up-circle-outline' as const,
    headerIconColor: '#DC2626',
    counterpartyLabel: 'Credor *',
    counterpartyPlaceholder: 'Selecionar credor',
    counterpartyError: 'Selecione ou crie um credor',
    counterpartyPickerTitle: 'Selecionar Credor',
    counterpartySearchPlaceholder: 'Buscar credor...',
    counterpartySelectedIcon: 'store-check-outline' as const,
    counterpartyEmptyIcon: 'store-search-outline' as const,
    counterpartyActiveColor: '#4F46E5',
    categoryType: 'PAYABLE' as const,
    buttonVariant: 'primary' as const,
  },
  receivable: {
    title: 'Nova Conta a Receber',
    headerBgClass: 'bg-success-50',
    headerIcon: 'arrow-down-circle-outline' as const,
    headerIconColor: '#16A34A',
    counterpartyLabel: 'Devedor *',
    counterpartyPlaceholder: 'Selecionar devedor',
    counterpartyError: 'Selecione ou crie um devedor',
    counterpartyPickerTitle: 'Selecionar Devedor',
    counterpartySearchPlaceholder: 'Buscar devedor...',
    counterpartySelectedIcon: 'account-check-outline' as const,
    counterpartyEmptyIcon: 'account-search-outline' as const,
    counterpartyActiveColor: '#16A34A',
    categoryType: 'RECEIVABLE' as const,
    buttonVariant: 'success' as const,
  },
};

export function CreateAccountSheet({
  mode,
  visible,
  onClose,
  onSuccess,
  counterpartyItems,
  counterpartyLoading,
  onCounterpartySearchChange,
  renderCreateCounterpartySheet,
  isPending,
  onSubmitAccount,
}: CreateAccountSheetProps) {
  const config = MODE_CONFIG[mode];
  const sheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['92%'], []);

  const [counterpartyPickerOpen, setCounterpartyPickerOpen] = useState(false);
  const [createCounterpartyOpen, setCreateCounterpartyOpen] = useState(false);
  const [pendingCounterpartyName, setPendingCounterpartyName] = useState('');
  const [selectedCounterparty, setSelectedCounterparty] =
    useState<AccountCounterpartyOption | null>(null);
  const [counterpartyError, setCounterpartyError] = useState('');

  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [pendingCategoryName, setPendingCategoryName] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(
    null
  );

  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [createTagOpen, setCreateTagOpen] = useState(false);
  const [pendingTagName, setPendingTagName] = useState('');
  const [selectedTags, setSelectedTags] = useState<Tag[]>([]);

  const [firstDueDate, setFirstDueDate] = useState(todayIso());
  const [showCalendar, setShowCalendar] = useState(false);

  const { data: categoriesData, isLoading: categoriesLoading } = useCategories(
    config.categoryType
  );
  const { data: tagsData, isLoading: tagsLoading } = useTags();

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { amount: '', installmentCount: 1, notes: '' },
  });

  const installmentCount = watch('installmentCount');

  useEffect(() => {
    if (visible) {
      reset({ amount: '', installmentCount: 1, notes: '' });
      setSelectedCounterparty(null);
      setSelectedCategory(null);
      setSelectedTags([]);
      setFirstDueDate(todayIso());
      setShowCalendar(false);
      setCounterpartyError('');
      onCounterpartySearchChange('');
      sheetRef.current?.present();
    } else {
      sheetRef.current?.dismiss();
    }
  }, [visible, reset, onCounterpartySearchChange]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
    ),
    []
  );

  const onSubmit = (data: FormData) => {
    if (!selectedCounterparty) {
      setCounterpartyError(config.counterpartyError);
      return;
    }
    setCounterpartyError('');

    onSubmitAccount(
      {
        counterpartyId: selectedCounterparty.id,
        amount: Number.parseFloat(data.amount.replace(',', '.')),
        firstDueDate,
        installmentCount: data.installmentCount,
        categoryId: selectedCategory?.id,
        notes: data.notes || undefined,
        tagIds:
          selectedTags.length > 0 ? selectedTags.map(t => t.id) : undefined,
      },
      {
        onSuccess: () => {
          onSuccess?.();
          sheetRef.current?.dismiss();
        },
        onError: () => {
          Alert.alert(
            'Erro',
            'Não foi possível criar a conta. Tente novamente.'
          );
        },
      }
    );
  };

  const categoryItems = (categoriesData?.items ?? []).map(c => ({
    id: c.id,
    name: c.name,
  }));

  return (
    <>
      <BottomSheetModal
        ref={sheetRef}
        onDismiss={onClose}
        enableDynamicSizing={false}
        snapPoints={snapPoints}
        backdropComponent={renderBackdrop}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        handleIndicatorStyle={{ backgroundColor: '#e0e0e0', width: 40 }}
      >
        <BottomSheetScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 8,
            paddingBottom: 40,
          }}
        >
          <View className="flex-row items-center justify-between mb-6">
            <View className="flex-row items-center flex-1 mr-3">
              <View
                className={`w-9 h-9 rounded-xl ${config.headerBgClass} items-center justify-center mr-3`}
              >
                <MaterialCommunityIcons
                  name={config.headerIcon}
                  size={20}
                  color={config.headerIconColor}
                />
              </View>
              <Text
                variant="subheading"
                weight="bold"
                className="text-neutral-900"
              >
                {config.title}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              className="w-8 h-8 rounded-full bg-neutral-100 items-center justify-center"
            >
              <MaterialCommunityIcons name="close" size={18} color="#616161" />
            </TouchableOpacity>
          </View>

          <Text
            variant="label"
            weight="semibold"
            className="text-neutral-500 uppercase tracking-wider mb-2"
          >
            {config.counterpartyLabel}
          </Text>
          <TouchableOpacity
            onPress={() => setCounterpartyPickerOpen(true)}
            className={`flex-row items-center bg-neutral-50 border rounded-xl px-4 py-3 mb-1 ${
              counterpartyError ? 'border-danger-400' : 'border-neutral-200'
            }`}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons
              name={
                selectedCounterparty
                  ? config.counterpartySelectedIcon
                  : config.counterpartyEmptyIcon
              }
              size={18}
              color={
                selectedCounterparty
                  ? config.counterpartyActiveColor
                  : '#9E9E9E'
              }
            />
            <Text
              variant="body"
              className={`flex-1 ml-2 ${selectedCounterparty ? 'text-neutral-900' : 'text-neutral-400'}`}
            >
              {selectedCounterparty
                ? selectedCounterparty.name
                : config.counterpartyPlaceholder}
            </Text>
            {selectedCounterparty ? (
              <TouchableOpacity
                onPress={e => {
                  e.stopPropagation();
                  setSelectedCounterparty(null);
                }}
              >
                <MaterialCommunityIcons
                  name="close-circle"
                  size={16}
                  color="#9E9E9E"
                />
              </TouchableOpacity>
            ) : (
              <MaterialCommunityIcons
                name="chevron-down"
                size={18}
                color="#9E9E9E"
              />
            )}
          </TouchableOpacity>
          {counterpartyError ? (
            <Text variant="caption" className="text-danger-600 mb-3">
              {counterpartyError}
            </Text>
          ) : null}

          <View className="mt-3">
            <Text
              variant="label"
              weight="semibold"
              className="text-neutral-500 uppercase tracking-wider mb-2"
            >
              Valor *
            </Text>
            <Controller
              control={control}
              name="amount"
              render={({ field }) => (
                <CurrencyInput
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.amount?.message}
                />
              )}
            />
          </View>

          <View className="mt-4">
            <Text
              variant="label"
              weight="semibold"
              className="text-neutral-500 uppercase tracking-wider mb-2"
            >
              1º Vencimento *
            </Text>
            <TouchableOpacity
              onPress={() => setShowCalendar(v => !v)}
              className="flex-row items-center bg-neutral-50 border border-neutral-200 rounded-xl px-4 py-3"
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons
                name="calendar-outline"
                size={18}
                color="#4F46E5"
              />
              <Text variant="body" className="text-neutral-900 ml-2 flex-1">
                {isoToDisplay(firstDueDate)}
              </Text>
              <MaterialCommunityIcons
                name={showCalendar ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#9E9E9E"
              />
            </TouchableOpacity>
            {showCalendar && (
              <View className="mt-2 border border-neutral-200 rounded-xl overflow-hidden bg-white p-2">
                <CalendarPicker
                  value={firstDueDate}
                  onChange={date => {
                    setFirstDueDate(date);
                    setShowCalendar(false);
                  }}
                />
              </View>
            )}
          </View>

          <View className="mt-4">
            <Text
              variant="label"
              weight="semibold"
              className="text-neutral-500 uppercase tracking-wider mb-2"
            >
              Parcelas
            </Text>
            <View className="flex-row flex-wrap gap-2 mb-2">
              {QUICK_INSTALLMENTS.map(n => (
                <TouchableOpacity
                  key={n}
                  onPress={() => setValue('installmentCount', n)}
                  className={`px-4 py-2 rounded-full border ${
                    installmentCount === n
                      ? 'bg-primary-700 border-primary-700'
                      : 'bg-white border-neutral-200'
                  }`}
                  activeOpacity={0.7}
                >
                  <Text
                    variant="label"
                    weight="semibold"
                    className={
                      installmentCount === n ? 'text-white' : 'text-neutral-600'
                    }
                  >
                    {n === 1 ? 'À vista' : `${n}x`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {!QUICK_INSTALLMENTS.includes(installmentCount) && (
              <Text variant="caption" className="text-primary-700 mb-1">
                {installmentCount}x selecionado
              </Text>
            )}
            <View className="flex-row items-center">
              <Text variant="caption" className="text-neutral-500 mr-3">
                Outro:
              </Text>
              <Controller
                control={control}
                name="installmentCount"
                render={({ field }) => (
                  <TextInput
                    className="w-20 bg-neutral-50 border border-neutral-200 rounded-xl px-3 py-2 text-base text-neutral-900 text-center"
                    placeholder="Nº"
                    placeholderTextColor="#9E9E9E"
                    value={field.value === 0 ? '' : String(field.value)}
                    onChangeText={v => {
                      const n = Number.parseInt(v, 10);
                      if (!Number.isNaN(n) && n >= 1 && n <= 120) {
                        field.onChange(n);
                      } else if (v === '') {
                        field.onChange(1);
                      }
                    }}
                    keyboardType="number-pad"
                  />
                )}
              />
            </View>
          </View>

          <View className="mt-4">
            <Text
              variant="label"
              weight="semibold"
              className="text-neutral-500 uppercase tracking-wider mb-2"
            >
              Categoria
            </Text>
            <TouchableOpacity
              onPress={() => setCategoryPickerOpen(true)}
              className="flex-row items-center bg-neutral-50 border border-neutral-200 rounded-xl px-4 py-3"
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons
                name="tag-outline"
                size={18}
                color="#9E9E9E"
              />
              <Text
                variant="body"
                className={`flex-1 ml-2 ${selectedCategory ? 'text-neutral-900' : 'text-neutral-400'}`}
              >
                {selectedCategory ? selectedCategory.name : 'Opcional'}
              </Text>
              {selectedCategory ? (
                <TouchableOpacity
                  onPress={e => {
                    e.stopPropagation();
                    setSelectedCategory(null);
                  }}
                >
                  <MaterialCommunityIcons
                    name="close-circle"
                    size={16}
                    color="#9E9E9E"
                  />
                </TouchableOpacity>
              ) : (
                <MaterialCommunityIcons
                  name="chevron-down"
                  size={18}
                  color="#9E9E9E"
                />
              )}
            </TouchableOpacity>
          </View>

          <View className="mt-4">
            <Text
              variant="label"
              weight="semibold"
              className="text-neutral-500 uppercase tracking-wider mb-2"
            >
              Observações
            </Text>
            <Controller
              control={control}
              name="notes"
              render={({ field }) => (
                <TextInput
                  className="bg-neutral-50 border border-neutral-200 rounded-xl px-4 py-3 text-base text-neutral-900"
                  placeholder="Opcional"
                  placeholderTextColor="#9E9E9E"
                  value={field.value}
                  onChangeText={field.onChange}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              )}
            />
          </View>

          <View className="mt-4 mb-6">
            <Text
              variant="label"
              weight="semibold"
              className="text-neutral-500 uppercase tracking-wider mb-2"
            >
              Tags
            </Text>
            <TouchableOpacity
              onPress={() => setTagPickerOpen(true)}
              activeOpacity={0.7}
              className="flex-row items-center bg-neutral-50 border border-neutral-200 rounded-xl px-4 py-3"
            >
              <MaterialCommunityIcons
                name="label-multiple-outline"
                size={18}
                color="#9E9E9E"
              />
              <Text
                variant="body"
                className={`flex-1 ml-2 ${
                  selectedTags.length > 0
                    ? 'text-neutral-900'
                    : 'text-neutral-400'
                }`}
              >
                {selectedTags.length === 0
                  ? 'Opcional'
                  : `${selectedTags.length} tag${selectedTags.length > 1 ? 's' : ''} selecionada${selectedTags.length > 1 ? 's' : ''}`}
              </Text>
              <MaterialCommunityIcons
                name="chevron-down"
                size={18}
                color="#9E9E9E"
              />
            </TouchableOpacity>
            {selectedTags.length > 0 && (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: 6,
                  marginTop: 8,
                }}
              >
                {selectedTags.map(tag => (
                  <TagChip
                    key={tag.id}
                    tag={tag}
                    size="sm"
                    onRemove={() =>
                      setSelectedTags(prev => prev.filter(t => t.id !== tag.id))
                    }
                  />
                ))}
              </View>
            )}
          </View>

          <Button
            label={isPending ? 'Salvando...' : 'Salvar Conta'}
            variant={config.buttonVariant}
            size="lg"
            fullWidth
            loading={isPending}
            onPress={handleSubmit(onSubmit)}
          />
        </BottomSheetScrollView>
      </BottomSheetModal>

      <SearchablePickerSheet
        visible={counterpartyPickerOpen}
        title={config.counterpartyPickerTitle}
        items={counterpartyItems}
        isLoading={counterpartyLoading}
        searchPlaceholder={config.counterpartySearchPlaceholder}
        onSearchChange={onCounterpartySearchChange}
        onSelect={item => {
          setSelectedCounterparty({ id: item.id, name: item.name });
          setCounterpartyError('');
        }}
        onCreateNew={name => {
          setCounterpartyPickerOpen(false);
          setPendingCounterpartyName(name);
          setCreateCounterpartyOpen(true);
        }}
        onClose={() => setCounterpartyPickerOpen(false)}
      />

      {renderCreateCounterpartySheet({
        visible: createCounterpartyOpen,
        initialName: pendingCounterpartyName,
        onCreated: item => {
          setSelectedCounterparty(item);
          setCounterpartyError('');
        },
        onClose: () => setCreateCounterpartyOpen(false),
      })}

      <SearchablePickerSheet
        visible={categoryPickerOpen}
        title="Selecionar Categoria"
        items={categoryItems}
        isLoading={categoriesLoading}
        searchPlaceholder="Buscar categoria..."
        onSelect={item => {
          const cat = categoriesData?.items.find(c => c.id === item.id);
          setSelectedCategory(
            cat ?? {
              id: item.id,
              name: item.name,
              type: config.categoryType,
              color: '#6B7280',
            }
          );
        }}
        onCreateNew={name => {
          setCategoryPickerOpen(false);
          setPendingCategoryName(name);
          setCreateCategoryOpen(true);
        }}
        onClose={() => setCategoryPickerOpen(false)}
      />

      <CreateCategorySheet
        visible={createCategoryOpen}
        initialName={pendingCategoryName}
        type={config.categoryType}
        onCreated={category => {
          setSelectedCategory(category);
        }}
        onClose={() => setCreateCategoryOpen(false)}
      />

      <TagPickerSheet
        visible={tagPickerOpen}
        tags={tagsData?.items ?? []}
        isLoading={tagsLoading}
        selectedIds={selectedTags.map(t => t.id)}
        onConfirm={ids => {
          const allTags = tagsData?.items ?? [];
          setSelectedTags(allTags.filter(t => ids.includes(t.id)));
        }}
        onCreateNew={name => {
          setTagPickerOpen(false);
          setPendingTagName(name);
          setCreateTagOpen(true);
        }}
        onClose={() => setTagPickerOpen(false)}
      />

      <CreateTagSheet
        visible={createTagOpen}
        initialName={pendingTagName}
        onCreated={tag => {
          setSelectedTags(prev =>
            prev.some(t => t.id === tag.id) ? prev : [...prev, tag]
          );
          setCreateTagOpen(false);
        }}
        onClose={() => setCreateTagOpen(false)}
      />
    </>
  );
}
