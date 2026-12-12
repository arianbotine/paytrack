import { Box, Skeleton, TableRow, TableCell } from '@mui/material';
import { motion } from 'framer-motion';

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
}

export function TableSkeleton({
  rows = 5,
  columns = 6,
}: Readonly<TableSkeletonProps>) {
  return (
    <>
      {Array.from({ length: rows }, (_, rowIndex) => (
        <TableRow key={`table-row-${rowIndex}`}>
          {Array.from({ length: columns }, (_, colIndex) => (
            <TableCell key={`table-cell-${rowIndex}-${colIndex}`}>
              <Skeleton
                variant="text"
                width="100%"
                height={20}
                sx={{ borderRadius: 1 }}
                animation="wave"
              />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

interface CardSkeletonProps {
  count?: number;
}

export function CardSkeleton({ count = 4 }: Readonly<CardSkeletonProps>) {
  return (
    <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
      {Array.from({ length: count }, (_, i) => (
        <motion.div
          key={`card-skeleton-${i}`}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.1 }}
          style={{ flex: '1 1 240px', maxWidth: 320 }}
        >
          <Box
            sx={{
              p: 3,
              borderRadius: 2,
              border: 1,
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Skeleton
              variant="text"
              width="60%"
              height={20}
              sx={{ mb: 1, borderRadius: 1 }}
            />
            <Skeleton
              variant="text"
              width="80%"
              height={32}
              sx={{ mb: 1, borderRadius: 1 }}
            />
            <Skeleton
              variant="text"
              width="40%"
              height={16}
              sx={{ borderRadius: 1 }}
            />
          </Box>
        </motion.div>
      ))}
    </Box>
  );
}

export function FormSkeleton() {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {Array.from({ length: 4 }, (_, i) => (
        <Box key={`form-field-${i}`}>
          <Skeleton
            variant="text"
            width={100}
            height={16}
            sx={{ mb: 1, borderRadius: 1 }}
          />
          <Skeleton
            variant="rectangular"
            width="100%"
            height={40}
            sx={{ borderRadius: 2 }}
          />
        </Box>
      ))}
    </Box>
  );
}

export function MobileAccountCardsSkeleton({
  count = 3,
}: Readonly<{ count?: number }>) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {Array.from({ length: count }, (_, i) => (
        <Box
          key={`mobile-account-skeleton-${i}`}
          sx={{
            p: 2,
            borderRadius: 2,
            border: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <Skeleton
            variant="text"
            width="65%"
            height={24}
            sx={{ mb: 1, borderRadius: 1 }}
          />
          <Box sx={{ display: 'flex', gap: 1, mb: 1.5 }}>
            <Skeleton variant="rounded" width={72} height={24} />
            <Skeleton variant="rounded" width={56} height={24} />
          </Box>
          <Skeleton
            variant="text"
            width="45%"
            height={20}
            sx={{ mb: 1, borderRadius: 1 }}
          />
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              mb: 1.5,
            }}
          >
            <Skeleton variant="text" width="40%" height={32} />
            <Skeleton variant="rounded" width={76} height={24} />
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Skeleton
              variant="rounded"
              height={44}
              sx={{ flex: 1, borderRadius: 1.5 }}
            />
            <Skeleton
              variant="rounded"
              width={44}
              height={44}
              sx={{ borderRadius: 1.5 }}
            />
          </Box>
        </Box>
      ))}
    </Box>
  );
}
