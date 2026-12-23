import React from 'react';
import {
  Box,
  ButtonBase,
  Card,
  CardContent,
  Typography,
  alpha,
} from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { motion } from 'framer-motion';

export interface SummaryCardCountAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  testId?: string;
}

interface SummaryCardProps {
  title: string;
  value: number;
  subtitle?: string;
  countAction?: SummaryCardCountAction;
  color: string;
  icon: React.ReactNode;
  trend?: {
    value: number;
    isPositive: boolean;
  };
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);

export const SummaryCard: React.FC<SummaryCardProps> = ({
  title,
  value,
  subtitle,
  countAction,
  color,
  icon,
  trend,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      <Card
        sx={{
          position: 'relative',
          overflow: 'hidden',
          '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 4,
            bgcolor: color,
          },
        }}
      >
        <CardContent>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 1.5,
            }}
          >
            <Box minWidth={0}>
              <Typography
                color="text.secondary"
                gutterBottom
                variant="body2"
                fontWeight={500}
              >
                {title}
              </Typography>
              <Typography
                variant="h5"
                fontWeight="bold"
                sx={{ color, fontVariantNumeric: 'tabular-nums' }}
              >
                {formatCurrency(value)}
              </Typography>

              {countAction ? (
                <Box sx={{ mt: 0.75 }}>
                  <ButtonBase
                    type="button"
                    disabled={countAction.disabled}
                    onClick={countAction.onClick}
                    aria-label={countAction.ariaLabel ?? countAction.label}
                    data-testid={countAction.testId}
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.25,
                      minHeight: 32,
                      px: 1.125,
                      py: 0.25,
                      borderRadius: 999,
                      border: 1,
                      borderColor: countAction.disabled
                        ? 'divider'
                        : alpha(color, 0.28),
                      bgcolor: countAction.disabled
                        ? 'action.hover'
                        : alpha(color, 0.08),
                      color: countAction.disabled ? 'text.disabled' : color,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      lineHeight: 1.2,
                      fontVariantNumeric: 'tabular-nums',
                      transition:
                        'background-color 150ms ease, border-color 150ms ease, transform 150ms ease',
                      cursor: countAction.disabled ? 'default' : 'pointer',
                      '&:hover': countAction.disabled
                        ? undefined
                        : {
                            bgcolor: alpha(color, 0.15),
                            borderColor: alpha(color, 0.45),
                          },
                      '&:active': countAction.disabled
                        ? undefined
                        : {
                            transform: 'scale(0.98)',
                          },
                      '&:focus-visible': {
                        outline: `2px solid ${color}`,
                        outlineOffset: 2,
                      },
                    }}
                  >
                    <span>{countAction.label}</span>
                    {!countAction.disabled && (
                      <ChevronRightIcon sx={{ fontSize: 16, mr: -0.35 }} />
                    )}
                  </ButtonBase>
                </Box>
              ) : (
                subtitle && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'inline-block', mt: 0.75 }}
                  >
                    {subtitle}
                  </Typography>
                )
              )}

              {trend && (
                <Box sx={{ display: 'flex', alignItems: 'center', mt: 0.5 }}>
                  <Typography
                    variant="caption"
                    sx={{
                      color: trend.isPositive ? 'success.main' : 'error.main',
                      fontWeight: 500,
                    }}
                  >
                    {trend.isPositive ? '+' : '-'}
                    {Math.abs(trend.value)}%
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ ml: 0.5 }}
                  >
                    vs mês anterior
                  </Typography>
                </Box>
              )}
            </Box>
            <Box
              sx={{
                p: 1.5,
                borderRadius: 2,
                bgcolor: alpha(color, 0.12),
                color: color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {icon}
            </Box>
          </Box>
        </CardContent>
      </Card>
    </motion.div>
  );
};
