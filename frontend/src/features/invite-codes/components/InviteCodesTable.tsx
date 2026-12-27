import { useState } from 'react';
import {
  Box,
  Chip,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import ContentCopy from '@mui/icons-material/ContentCopy';
import Check from '@mui/icons-material/Check';
import ShareOutlined from '@mui/icons-material/ShareOutlined';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import {
  STATUS_META,
  buildInviteShareText,
  copyTextToClipboard,
  formatExpirationLocal,
  formatInviteCode,
  formatRelativeExpiration,
  getRoleChipColor,
  getRoleLabel,
  type InviteCodeItem,
} from '../inviteCodeUtils';

interface InviteCodesTableProps {
  codes: InviteCodeItem[];
  isLoading: boolean;
  showOrganization?: boolean;
  onRequestRevoke: (item: InviteCodeItem) => void;
}

export function InviteCodesTable({
  codes,
  isLoading,
  showOrganization = false,
  onRequestRevoke,
}: Readonly<InviteCodesTableProps>) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  const handleCopyCode = async (item: InviteCodeItem) => {
    const ok = await copyTextToClipboard(formatInviteCode(item.code));
    if (ok) {
      setCopiedId(item.id);
      setTimeout(
        () => setCopiedId(prev => (prev === item.id ? null : prev)),
        2000
      );
    }
  };

  const handleCopyInvite = async (item: InviteCodeItem) => {
    const text = buildInviteShareText({
      code: item.code,
      purpose: item.purpose,
      organizationName: item.organization?.name,
      role: item.role,
      expiresAt: item.expiresAt,
    });
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedInviteId(item.id);
      setTimeout(
        () => setCopiedInviteId(prev => (prev === item.id ? null : prev)),
        2000
      );
    }
  };

  const colSpan = showOrganization ? 7 : 6;

  return (
    <TableContainer component={Paper}>
      <Table>
        <TableHead>
          <TableRow>
            {showOrganization && <TableCell>Organização / Tipo</TableCell>}
            <TableCell>Código</TableCell>
            <TableCell>Perfil</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Validade</TableCell>
            <TableCell>Uso / Origem</TableCell>
            <TableCell align="right">Ações</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={colSpan} align="center">
                Carregando...
              </TableCell>
            </TableRow>
          ) : codes.length === 0 ? (
            <TableRow>
              <TableCell colSpan={colSpan} align="center">
                Nenhum código de acesso gerado ainda.
              </TableCell>
            </TableRow>
          ) : (
            codes.map(item => {
              const statusMeta = STATUS_META[item.status];
              const isActive = item.status === 'ACTIVE';
              const isCreateOrg = item.purpose === 'CREATE_ORGANIZATION';

              return (
                <TableRow key={item.id} hover>
                  {showOrganization && (
                    <TableCell>
                      {isCreateOrg ? (
                        item.organization ? (
                          <Box>
                            <Typography variant="body2" fontWeight="medium">
                              {item.organization.name}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              Criada via código
                            </Typography>
                          </Box>
                        ) : (
                          <Box>
                            <Chip
                              label="Nova organização"
                              color="secondary"
                              variant="outlined"
                              size="small"
                            />
                            {item.initialMaxUsers !== null && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: 'block', mt: 0.25 }}
                              >
                                Limite inicial: {item.initialMaxUsers}
                              </Typography>
                            )}
                          </Box>
                        )
                      ) : (
                        <Typography variant="body2" fontWeight="medium">
                          {item.organization?.name || '-'}
                        </Typography>
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    <Typography
                      variant="body2"
                      sx={{
                        fontFamily:
                          'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                        fontWeight: 700,
                        letterSpacing: '0.1em',
                        color: isActive ? 'text.primary' : 'text.disabled',
                      }}
                    >
                      {formatInviteCode(item.code)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={getRoleLabel(item.role)}
                      color={getRoleChipColor(item.role)}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={statusMeta.label}
                      color={statusMeta.color}
                      size="small"
                      variant={isActive ? 'filled' : 'outlined'}
                    />
                  </TableCell>
                  <TableCell>
                    <Box>
                      <Typography variant="body2">
                        {formatExpirationLocal(item.expiresAt)}
                      </Typography>
                      {isActive && (
                        <Typography variant="caption" color="text.secondary">
                          {formatRelativeExpiration(item.expiresAt)}
                        </Typography>
                      )}
                    </Box>
                  </TableCell>
                  <TableCell>
                    {item.usedBy ? (
                      <Box>
                        <Typography variant="body2">
                          Usado por {item.usedBy.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {item.usedBy.email}
                        </Typography>
                      </Box>
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        Criado por {item.createdBy?.name || 'Sistema'}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">
                    {isActive && (
                      <>
                        <Tooltip
                          title={
                            copiedId === item.id
                              ? 'Código copiado!'
                              : 'Copiar código'
                          }
                        >
                          <IconButton
                            size="small"
                            onClick={() => handleCopyCode(item)}
                          >
                            {copiedId === item.id ? (
                              <Check color="success" fontSize="small" />
                            ) : (
                              <ContentCopy fontSize="small" />
                            )}
                          </IconButton>
                        </Tooltip>
                        <Tooltip
                          title={
                            copiedInviteId === item.id
                              ? 'Convite copiado!'
                              : 'Copiar convite'
                          }
                        >
                          <IconButton
                            size="small"
                            onClick={() => handleCopyInvite(item)}
                          >
                            {copiedInviteId === item.id ? (
                              <Check color="success" fontSize="small" />
                            ) : (
                              <ShareOutlined fontSize="small" />
                            )}
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Revogar código">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => onRequestRevoke(item)}
                          >
                            <BlockOutlined fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
