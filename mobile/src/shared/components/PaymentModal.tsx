import { useState, useEffect } from 'react';
import { View, TouchableOpacity, Alert } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from './Text';
import { CurrencyInput } from './CurrencyInput';
import { Button } from './Button';
import { PaymentMethodPicker } from './PaymentMethodPicker';
import { CalendarPicker } from './CalendarPicker';
import { FormBottomSheet } from './FormBottomSheet';
import type { PaymentMethod } from '@lib/types';

const SNAP_POINTS = ['75%'];

function todayIso(): string {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

function isoToDisplay(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

interface PaymentModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (
    amount: number,
    method: PaymentMethod,
    paymentDate: string
  ) => void;
  loading?: boolean;
  title: string;
  defaultAmount?: number;
  maxAmount?: number;
  confirmLabel?: string;
}

export function PaymentModal({
  visible,
  onClose,
  onConfirm,
  loading = false,
  title,
  defaultAmount,
  maxAmount,
  confirmLabel = 'Confirmar',
}: PaymentModalProps) {
  const [amount, setAmount] = useState(
    defaultAmount != null ? String(defaultAmount.toFixed(2)) : ''
  );
  const [method, setMethod] = useState<PaymentMethod>('PIX');
  const [paymentDate, setPaymentDate] = useState(todayIso);
  const [showCalendar, setShowCalendar] = useState(false);
  const effectiveMaxAmount = maxAmount ?? defaultAmount;

  const toCents = (value: number): number => Math.round(value * 100);

  useEffect(() => {
    if (visible) {
      setAmount(defaultAmount != null ? String(defaultAmount.toFixed(2)) : '');
      setMethod('PIX');
      setPaymentDate(todayIso());
      setShowCalendar(false);
    }
  }, [visible, defaultAmount]);

  const handleConfirm = () => {
    const parsed = Number.parseFloat(amount.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed <= 0) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }

    if (
      effectiveMaxAmount != null &&
      toCents(parsed) > toCents(effectiveMaxAmount)
    ) {
      Alert.alert(
        'Valor acima do permitido',
        `O valor máximo para esta parcela é R$ ${effectiveMaxAmount.toFixed(2)}.`
      );
      return;
    }

    onConfirm(parsed, method, paymentDate);
  };

  return (
    <FormBottomSheet
      visible={visible}
      onClose={onClose}
      title={title}
      snapPoints={SNAP_POINTS}
    >
      {/* Amount */}
      <Text
        variant="label"
        weight="semibold"
        className="text-neutral-500 uppercase tracking-wider mb-2"
      >
        Valor
      </Text>
      <View className="mb-5">
        <CurrencyInput value={amount} onChangeText={setAmount} />
      </View>

      {/* Payment date */}
      <Text
        variant="label"
        weight="semibold"
        className="text-neutral-500 uppercase tracking-wider mb-2"
      >
        Data
      </Text>
      <TouchableOpacity
        onPress={() => setShowCalendar(v => !v)}
        activeOpacity={0.7}
        className={`flex-row items-center bg-neutral-50 border rounded-xl px-4 py-3 mb-3 ${
          showCalendar ? 'border-primary-700' : 'border-neutral-200'
        }`}
      >
        <MaterialCommunityIcons
          name="calendar-outline"
          size={20}
          color={showCalendar ? '#1976d2' : '#9e9e9e'}
          style={{ marginRight: 8 }}
        />
        <Text
          variant="body"
          weight="semibold"
          className={
            showCalendar ? 'text-primary-700 flex-1' : 'text-neutral-900 flex-1'
          }
        >
          {isoToDisplay(paymentDate)}
        </Text>
        <MaterialCommunityIcons
          name={showCalendar ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={showCalendar ? '#1976d2' : '#9e9e9e'}
        />
      </TouchableOpacity>
      {showCalendar && (
        <View className="mb-5">
          <CalendarPicker
            value={paymentDate}
            onChange={iso => {
              setPaymentDate(iso);
              setShowCalendar(false);
            }}
          />
        </View>
      )}
      {!showCalendar && <View className="mb-2" />}

      {/* Payment method */}
      <Text
        variant="label"
        weight="semibold"
        className="text-neutral-500 uppercase tracking-wider mb-3"
      >
        Forma de Pagamento
      </Text>
      <PaymentMethodPicker value={method} onChange={setMethod} />

      {/* Confirm */}
      <View className="mt-5">
        <Button
          label={confirmLabel}
          variant="primary"
          size="lg"
          fullWidth
          loading={loading}
          onPress={handleConfirm}
        />
      </View>
    </FormBottomSheet>
  );
}
