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

const parsePastedDecimalValue = (rawText: string): number | null => {
  const sanitized = rawText.replaceAll(/[^\d.,]/g, '').trim();
  if (!sanitized) return null;

  const hasComma = sanitized.includes(',');
  const hasDot = sanitized.includes('.');
  if (!hasComma && !hasDot) return null;

  let normalized: string;
  if (hasComma && hasDot) {
    const lastComma = sanitized.lastIndexOf(',');
    const lastDot = sanitized.lastIndexOf('.');
    const decimalSep = lastComma > lastDot ? ',' : '.';
    const thousandSep = decimalSep === ',' ? '.' : ',';
    normalized = sanitized.replaceAll(thousandSep, '').replace(decimalSep, '.');
  } else {
    const sep = hasComma ? ',' : '.';
    const parts = sanitized.split(sep);
    if (parts.length !== 2 || parts[1].length === 0 || parts[1].length > 2) {
      return null;
    }
    normalized = `${parts[0]}.${parts[1]}`;
  }

  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100) / 100;
};

export const CurrencyField = forwardRef<HTMLInputElement, CurrencyFieldProps>(
  (
    {
      value,
      onChange,
      currencySymbol = 'R$',
      placeholder = '0,00',
      onFocus,
      onBlur,
      onPaste,
      InputProps,
      inputProps,
      ...props
    },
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

    const handlePaste = useCallback(
      (event: React.ClipboardEvent<HTMLInputElement>) => {
        const pastedText = event.clipboardData.getData('text');
        const parsedDecimal = parsePastedDecimalValue(pastedText);
        if (parsedDecimal !== null) {
          event.preventDefault();
          onChange?.(parsedDecimal);
        }
        onPaste?.(event);
      },
      [onChange, onPaste]
    );

    const displayValue = formatValue(value ?? null);

    return (
      <TextField
        {...props}
        ref={ref}
        value={displayValue}
        placeholder={placeholder}
        onChange={handleChange}
        onFocus={onFocus}
        onBlur={onBlur}
        onPaste={handlePaste}
        type="text"
        inputMode="numeric"
        inputProps={{
          ...inputProps,
          style: {
            fontVariantNumeric: 'tabular-nums',
            ...inputProps?.style,
          },
        }}
        InputProps={{
          ...InputProps,
          startAdornment: (
            <InputAdornment position="start">{currencySymbol}</InputAdornment>
          ),
        }}
      />
    );
  }
);

CurrencyField.displayName = 'CurrencyField';
