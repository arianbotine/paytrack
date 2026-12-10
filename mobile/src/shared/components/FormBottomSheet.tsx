import { useRef, useEffect, useCallback, type ReactNode } from 'react';
import { View, TouchableOpacity } from 'react-native';
import {
  BottomSheetModal,
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@lib/colors';
import { Text } from './Text';

const DEFAULT_SNAP_POINTS = ['70%'];

type FormBottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  snapPoints?: (string | number)[];
  children: ReactNode;
};

export function FormBottomSheet({
  visible,
  onClose,
  title,
  snapPoints = DEFAULT_SNAP_POINTS,
  children,
}: FormBottomSheetProps) {
  const sheetRef = useRef<BottomSheetModal>(null);

  useEffect(() => {
    if (visible) {
      sheetRef.current?.present();
    } else {
      sheetRef.current?.dismiss();
    }
  }, [visible]);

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

  return (
    <BottomSheetModal
      ref={sheetRef}
      onDismiss={onClose}
      enableDynamicSizing={false}
      snapPoints={snapPoints}
      backdropComponent={renderBackdrop}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      handleIndicatorStyle={{ backgroundColor: colors.neutral[300], width: 40 }}
    >
      <BottomSheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 8,
          paddingBottom: 40,
        }}
      >
        <View className="flex-row items-center justify-between mb-5">
          <Text
            variant="subheading"
            weight="bold"
            className="text-neutral-900 flex-1 mr-3"
          >
            {title}
          </Text>
          <TouchableOpacity
            onPress={onClose}
            className="w-8 h-8 rounded-full bg-neutral-100 items-center justify-center"
          >
            <MaterialCommunityIcons
              name="close"
              size={18}
              color={colors.neutral[700]}
            />
          </TouchableOpacity>
        </View>

        {children}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}
