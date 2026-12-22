import { View, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { formatDate } from '../../lib/formatters';
import { Card } from './Card';
import { CurrencyDisplay } from './CurrencyDisplay';
import { StatusBadge } from './StatusBadge';
import { TagChip } from './TagChip';
import { Text } from './Text';

interface AccountCardTag {
  id: string;
  name: string;
  color: string;
}

export interface AccountListCardProps {
  variant: 'payable' | 'receivable';
  counterpartyName: string;
  categoryName: string | null;
  tags?: AccountCardTag[];
  status: string;
  amount: number;
  nextDueAmount: number | null;
  nextDueDate: string | null;
  nextDueCurrencyVariant: 'expense' | 'income' | 'default';
  settledInstallments: number;
  installmentsCount: number;
  hasActions: boolean;
  progressBarClassName: string;
  primaryActionLabel: string;
  primaryActionIcon: 'cash-fast' | 'cash-plus';
  primaryActionIconColor: string;
  primaryActionTextClassName: string;
  primaryActionActiveBgClassName: string;
  onPressCard?: () => void;
  onPrimaryAction: () => void;
  onEdit?: () => void;
}

/**
 * Card compartilhado para listagem mobile de contas a pagar e a receber.
 */
export function AccountListCard({
  variant,
  counterpartyName,
  categoryName,
  tags,
  status,
  amount,
  nextDueAmount,
  nextDueDate,
  nextDueCurrencyVariant,
  settledInstallments,
  installmentsCount,
  hasActions,
  progressBarClassName,
  primaryActionLabel,
  primaryActionIcon,
  primaryActionIconColor,
  primaryActionTextClassName,
  primaryActionActiveBgClassName,
  onPressCard,
  onPrimaryAction,
  onEdit,
}: AccountListCardProps) {
  const isPaid = status === 'PAID';

  const cardBody = (
    <View className="px-4 pt-4 pb-3">
      <View className="flex-row items-center justify-between mb-3">
        <View className="flex-1 mr-3">
          <Text
            variant="title"
            weight="semibold"
            className="text-neutral-900"
            numberOfLines={1}
          >
            {counterpartyName}
          </Text>
          {categoryName && (
            <Text variant="caption" className="text-neutral-500 mt-0.5">
              {categoryName}
            </Text>
          )}
          {tags && tags.length > 0 && (
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 4,
                marginTop: 4,
              }}
            >
              {tags.slice(0, 3).map(tag => (
                <TagChip key={tag.id} tag={tag} size="sm" />
              ))}
              {tags.length > 3 && (
                <Text
                  variant="caption"
                  className="text-neutral-400 self-center"
                >
                  +{tags.length - 3}
                </Text>
              )}
            </View>
          )}
        </View>
        {onPressCard ? (
          <View className="flex-row items-center gap-2">
            <StatusBadge status={status} variant={variant} />
            <MaterialCommunityIcons
              name="chevron-right"
              size={18}
              color="#d4d4d4"
            />
          </View>
        ) : (
          <StatusBadge status={status} variant={variant} />
        )}
      </View>

      <View className="flex-row items-center justify-between mb-3">
        <View>
          <Text variant="label" className="text-neutral-400 mb-0.5">
            Total
          </Text>
          <CurrencyDisplay
            value={amount}
            variant="default"
            textVariant="subheading"
            weight="bold"
          />
        </View>
        {nextDueAmount != null && !isPaid && (
          <View className="items-end">
            <Text variant="label" className="text-neutral-400 mb-0.5">
              Próximo
            </Text>
            <CurrencyDisplay
              value={nextDueAmount}
              variant={nextDueCurrencyVariant}
              textVariant="body"
              weight="bold"
            />
          </View>
        )}
      </View>

      <View className="flex-row items-center gap-3">
        <View className="flex-row items-center">
          <MaterialCommunityIcons
            name="layers-outline"
            size={14}
            color="#9e9e9e"
          />
          <Text variant="caption" className="text-neutral-500 ml-1">
            {settledInstallments}/{installmentsCount} parcelas
          </Text>
        </View>
        {nextDueDate && !isPaid && (
          <View className="flex-row items-center">
            <MaterialCommunityIcons
              name="calendar-outline"
              size={14}
              color="#9e9e9e"
            />
            <Text variant="caption" className="text-neutral-500 ml-1">
              {formatDate(nextDueDate)}
            </Text>
          </View>
        )}
      </View>
    </View>
  );

  return (
    <Card variant="elevated" padding="none" className="mb-3 overflow-hidden">
      {onPressCard ? (
        <TouchableOpacity activeOpacity={0.85} onPress={onPressCard}>
          {cardBody}
        </TouchableOpacity>
      ) : (
        cardBody
      )}

      {installmentsCount > 1 && (
        <View className="h-1 bg-neutral-100">
          <View
            className={`h-1 ${progressBarClassName}`}
            style={{
              width: `${(settledInstallments / installmentsCount) * 100}%`,
            }}
          />
        </View>
      )}

      {hasActions && (
        <View className="flex-row border-t border-neutral-100">
          {onEdit && (
            <>
              <TouchableOpacity
                onPress={onEdit}
                activeOpacity={0.75}
                className="flex-1 flex-row items-center justify-center py-4 gap-1.5 active:bg-neutral-50"
              >
                <MaterialCommunityIcons
                  name="pencil-outline"
                  size={18}
                  color="#525252"
                />
                <Text
                  variant="label"
                  weight="medium"
                  className="text-neutral-600"
                >
                  Editar
                </Text>
              </TouchableOpacity>
              <View className="w-px bg-neutral-100" />
            </>
          )}
          <TouchableOpacity
            onPress={onPrimaryAction}
            activeOpacity={0.75}
            className={`flex-1 flex-row items-center justify-center py-4 gap-1.5 ${primaryActionActiveBgClassName}`}
          >
            <MaterialCommunityIcons
              name={primaryActionIcon}
              size={18}
              color={primaryActionIconColor}
            />
            <Text
              variant="label"
              weight="medium"
              className={primaryActionTextClassName}
            >
              {primaryActionLabel}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </Card>
  );
}
