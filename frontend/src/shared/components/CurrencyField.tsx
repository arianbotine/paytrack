import React, { forwardRef, useCallback } from 'react';
import { TextField, TextFieldProps, InputAdornment } from '@mui/material';

interface CurrencyFieldProps extends Omit<
  TextFieldProps,
  'onChange' | 'value'
> {
  value?: number | string | null;
  onChange?: (value: number | null) => void;
  currencySymbol?: string;
}

const formatValue = (num: number | string | null): string => {
  if (num === null || num === undefined || num === '') return '';

  const numericValue = typeof num === 'string' ? Number.parseFloat(num) : num;
  if (Number.isNaN(numericValue)) return '';

  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numericValue);
};

export const CurrencyField = forwardRef<HTMLInputElement, CurrencyFieldProps>(
  (
    { value, onChange, currencySymbol = 'R$', onFocus, onBlur, ...props },
    ref
  ) => {
    const handleChange = useCallback(
      (event: React.ChangeEvent<HTMLInputElement>) => {
        const inputValue = event.target.value;
        const digitsOnly = inputValue.replaceAll(/\D/g, '');

        if (digitsOnly === '') {
          onChange?.(null);
          return;
        }

        const numericValue = Number.parseInt(digitsOnly, 10) / 100;
        const roundedValue = Math.round(numericValue * 100) / 100;
        onChange?.(roundedValue);
      },
      [onChange]
    );

    const displayValue = formatValue(value || null);

    return (
      <TextField
        {...props}
        ref={ref}
        value={displayValue}
        onChange={handleChange}
        onFocus={onFocus}
        onBlur={onBlur}
        type="text"
        inputMode="numeric"
        InputProps={{
          ...props.InputProps,
          startAdornment: (
            <InputAdornment position="start">{currencySymbol}</InputAdornment>
          ),
        }}
      />
    );
  }
);

CurrencyField.displayName = 'CurrencyField';
