import { useState, useEffect } from 'react';
import { View, TouchableOpacity, Alert, Switch } from 'react-native';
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
    paymentDate: string,
    adjustInstallmentAmount?: boolean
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
  const [adjustInstallmentAmount, setAdjustInstallmentAmount] = useState(false);
  const effectiveMaxAmount = maxAmount ?? defaultAmount;

  const toCents = (value: number): number => Math.round(value * 100);
  const parsedAmount = Number.parseFloat(amount.replace(',', '.'));
  const hasAmountDifference =
    !Number.isNaN(parsedAmount) &&
    parsedAmount > 0 &&
    defaultAmount != null &&
    toCents(parsedAmount) !== toCents(defaultAmount);
  const isBelowDefault =
    hasAmountDifference &&
    defaultAmount != null &&
    toCents(parsedAmount) < toCents(defaultAmount);

  useEffect(() => {
    if (visible) {
      setAmount(defaultAmount != null ? String(defaultAmount.toFixed(2)) : '');
      setMethod('PIX');
      setPaymentDate(todayIso());
      setShowCalendar(false);
      setAdjustInstallmentAmount(false);
    }
  }, [visible, defaultAmount]);

  useEffect(() => {
    if (!hasAmountDifference && adjustInstallmentAmount) {
      setAdjustInstallmentAmount(false);
    }
  }, [hasAmountDifference, adjustInstallmentAmount]);

  const handleConfirm = () => {
    const parsed = Number.parseFloat(amount.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed <= 0) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }

    if (
      effectiveMaxAmount != null &&
      toCents(parsed) > toCents(effectiveMaxAmount) &&
      !adjustInstallmentAmount
    ) {
      Alert.alert(
        'Valor maior que o saldo',
        `O valor informado excede o saldo pendente da parcela (R$ ${effectiveMaxAmount.toFixed(2)}). Deseja ajustar o valor da parcela e confirmar?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Confirmar e Ajustar',
            onPress: () => onConfirm(parsed, method, paymentDate, true),
          },
        ]
      );
      return;
    }

    onConfirm(parsed, method, paymentDate, adjustInstallmentAmount);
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
      <View className={hasAmountDifference ? 'mb-3' : 'mb-5'}>
        <CurrencyInput value={amount} onChangeText={setAmount} />
      </View>

      {hasAmountDifference && (
        <View className="mb-5 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-1">
              <Text variant="body" weight="semibold" className="text-neutral-900">
                Ajustar valor da parcela
              </Text>
              <Text variant="caption" className="text-neutral-500 mt-0.5">
                {adjustInstallmentAmount
                  ? 'O valor da parcela será ajustado e marcado como quitado.'
                  : isBelowDefault
                    ? 'Sem ajuste, será registrado como baixa parcial.'
                    : 'O valor excede o saldo pendente; será solicitada confirmação.'}
              </Text>
            </View>
            <Switch
              value={adjustInstallmentAmount}
              onValueChange={setAdjustInstallmentAmount}
              trackColor={{ false: '#d4d4d4', true: '#90caf9' }}
              thumbColor={adjustInstallmentAmount ? '#1976d2' : '#f5f5f5'}
            />
          </View>
        </View>
      )}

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
