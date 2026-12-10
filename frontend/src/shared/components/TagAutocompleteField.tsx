import React from 'react';
import { Autocomplete, TextField, Chip, SxProps, Theme } from '@mui/material';

export interface TagOption {
  id: string;
  name: string;
  color?: string;
}

export interface TagAutocompleteFieldProps {
  tags: TagOption[];
  selectedTagIds: string[];
  onChange: (tagIds: string[]) => void;
  label: string;
  placeholder: string;
  helperText?: string;
  sx?: SxProps<Theme>;
}

export const TagAutocompleteField: React.FC<TagAutocompleteFieldProps> = ({
  tags,
  selectedTagIds,
  onChange,
  label,
  placeholder,
  helperText,
  sx,
}) => {
  const selectedTags = tags.filter(t => selectedTagIds.includes(t.id));

  return (
    <Autocomplete
      multiple
      value={selectedTags}
      onChange={(_, newValue) => {
        onChange(newValue.map(tag => tag.id));
      }}
      options={tags}
      getOptionLabel={option => option.name}
      renderInput={params => (
        <TextField
          {...params}
          label={label}
          placeholder={placeholder}
          size="small"
          helperText={helperText}
        />
      )}
      renderTags={(value, getTagProps) =>
        value.map((option, index) => (
          <Chip
            {...getTagProps({ index })}
            key={option.id}
            label={option.name}
            size="small"
            sx={{
              bgcolor: option.color || '#e0e0e0',
              color: '#fff',
              '& .MuiChip-deleteIcon': {
                color: 'rgba(255, 255, 255, 0.7)',
                '&:hover': {
                  color: '#fff',
                },
              },
            }}
          />
        ))
      }
      renderOption={(props, option) => {
        const { key, ...otherProps } = props;
        return (
          <li key={key} {...otherProps}>
            <Chip
              label={option.name}
              size="small"
              sx={{
                bgcolor: option.color || '#e0e0e0',
                color: '#fff',
              }}
            />
          </li>
        );
      }}
      sx={sx}
    />
  );
};
