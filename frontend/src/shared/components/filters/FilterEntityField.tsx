import React from 'react';
import {
  Autocomplete,
  Box,
  Checkbox,
  Chip,
  TextField,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { SxProps, Theme } from '@mui/material/styles';

export interface FilterEntityOption {
  id: string;
  name: string;
  color?: string;
}

interface FilterEntityFieldBaseProps<T extends FilterEntityOption> {
  label: string;
  placeholder?: string;
  options: readonly T[];
  helperText?: string;
  noOptionsText?: string;
  disabled?: boolean;
  startIcon?: React.ReactNode;
  sx?: SxProps<Theme>;
}

export interface FilterSingleEntityFieldProps<
  T extends FilterEntityOption,
> extends FilterEntityFieldBaseProps<T> {
  multiple?: false;
  value: string | null;
  onChange: (value: string | null) => void;
}

export interface FilterMultiEntityFieldProps<
  T extends FilterEntityOption,
> extends FilterEntityFieldBaseProps<T> {
  multiple: true;
  value: string[];
  onChange: (value: string[]) => void;
  limitTags?: number;
}

export type FilterEntityFieldProps<T extends FilterEntityOption> =
  FilterSingleEntityFieldProps<T> | FilterMultiEntityFieldProps<T>;

function ColorDot({ color }: { color: string }) {
  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{
        width: 10,
        height: 10,
        borderRadius: '50%',
        bgcolor: color,
        flexShrink: 0,
      }}
    />
  );
}

/**
 * Campo padronizado de seleção de entidades (fornecedores, clientes, categorias e tags).
 *
 * Unifica renderização de indicadores de cor, chips com contraste seguro em temas
 * claro/escuro e mensagens vazias em português.
 */
export function FilterEntityField<T extends FilterEntityOption>(
  props: FilterEntityFieldProps<T>
) {
  const {
    label,
    placeholder,
    options,
    helperText,
    noOptionsText = 'Nenhuma opção encontrada',
    disabled = false,
    startIcon,
    sx,
  } = props;

  const safeOptions = Array.isArray(options) ? options : [];

  const baseSx: SxProps<Theme> = [
    {
      '& .MuiOutlinedInput-root': {
        bgcolor: 'background.paper',
      },
    },
    ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
  ];

  if (props.multiple) {
    const selectedOptions = safeOptions.filter(option =>
      props.value.includes(option.id)
    );

    return (
      <Autocomplete<T, true, false, false>
        multiple
        size="small"
        disabled={disabled}
        limitTags={props.limitTags ?? 2}
        options={safeOptions as T[]}
        value={selectedOptions}
        getOptionLabel={option => option.name}
        isOptionEqualToValue={(option, value) => option.id === value.id}
        onChange={(_, newValue) =>
          props.onChange(newValue.map(item => item.id))
        }
        noOptionsText={noOptionsText}
        renderOption={(optionProps, option, { selected }) => {
          const { key, ...rest } = optionProps;
          return (
            <li key={key} {...rest}>
              <Checkbox
                checked={selected}
                size="small"
                sx={{ mr: 0.75, p: 0.25 }}
              />
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {option.color && <ColorDot color={option.color} />}
                <Typography variant="body2">{option.name}</Typography>
              </Box>
            </li>
          );
        }}
        renderTags={(tagValues, getTagProps) =>
          tagValues.map((option, index) => {
            const { key, ...tagProps } = getTagProps({ index });
            const chipColor = option.color;

            return (
              <Chip
                key={key}
                {...tagProps}
                label={option.name}
                size="small"
                variant="outlined"
                icon={
                  chipColor ? (
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        bgcolor: chipColor,
                        ml: 0.75,
                        flexShrink: 0,
                      }}
                    />
                  ) : undefined
                }
                sx={
                  chipColor
                    ? {
                        bgcolor: alpha(chipColor, 0.12),
                        borderColor: alpha(chipColor, 0.45),
                        color: 'text.primary',
                      }
                    : undefined
                }
              />
            );
          })
        }
        renderInput={params => (
          <TextField
            {...params}
            label={label}
            placeholder={selectedOptions.length === 0 ? placeholder : undefined}
            helperText={helperText}
            size="small"
            InputProps={{
              ...params.InputProps,
              startAdornment: startIcon ? (
                <>
                  <Box
                    component="span"
                    aria-hidden="true"
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      ml: 0.75,
                      mr: 0.25,
                      color: 'action.active',
                    }}
                  >
                    {startIcon}
                  </Box>
                  {params.InputProps.startAdornment}
                </>
              ) : (
                params.InputProps.startAdornment
              ),
            }}
          />
        )}
        sx={baseSx}
      />
    );
  }

  const selectedOption =
    safeOptions.find(option => option.id === props.value) ?? null;

  return (
    <Autocomplete<T, false, false, false>
      size="small"
      disabled={disabled}
      options={safeOptions as T[]}
      value={selectedOption}
      getOptionLabel={option => option.name}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      onChange={(_, newValue) => props.onChange(newValue?.id ?? null)}
      noOptionsText={noOptionsText}
      renderOption={(optionProps, option) => {
        const { key, ...rest } = optionProps;
        return (
          <li key={key} {...rest}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {option.color && <ColorDot color={option.color} />}
              <Typography variant="body2">{option.name}</Typography>
            </Box>
          </li>
        );
      }}
      renderInput={params => (
        <TextField
          {...params}
          label={label}
          placeholder={placeholder}
          helperText={helperText}
          size="small"
          InputProps={{
            ...params.InputProps,
            startAdornment: startIcon ? (
              <>
                <Box
                  component="span"
                  aria-hidden="true"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    ml: 0.75,
                    mr: 0.25,
                    color: 'action.active',
                  }}
                >
                  {startIcon}
                </Box>
                {params.InputProps.startAdornment}
              </>
            ) : (
              params.InputProps.startAdornment
            ),
          }}
        />
      )}
      sx={baseSx}
    />
  );
}
