import {
  Box,
  Container,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActionArea,
  Chip,
} from '@mui/material';
import Business from '@mui/icons-material/Business';
import People from '@mui/icons-material/People';
import AdminPanelSettings from '@mui/icons-material/AdminPanelSettings';
import ToggleOn from '@mui/icons-material/ToggleOn';
import VpnKeyOutlined from '@mui/icons-material/VpnKeyOutlined';
import ConfirmationNumberOutlined from '@mui/icons-material/ConfirmationNumberOutlined';
import { useNavigate } from 'react-router-dom';
import { useAdminTicketsSummary } from '@/features/tickets/hooks/useTickets';

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const { data: ticketsSummary } = useAdminTicketsSummary(true);
  const pendingAdminTickets = ticketsSummary?.pendingAdminCount ?? 0;

  const adminSections = [
    {
      title: 'Organizações',
      description: 'Gerenciar todas as organizações do sistema',
      icon: <Business sx={{ fontSize: 48 }} />,
      path: '/admin/organizations',
      color: 'primary.main',
    },
    {
      title: 'Códigos de Acesso',
      description: 'Gerar e revogar códigos de acesso e criação',
      icon: <VpnKeyOutlined sx={{ fontSize: 48 }} />,
      path: '/admin/invite-codes',
      color: 'warning.main',
    },
    {
      title: 'Tickets',
      description: 'Triar bugs, melhorias e feedback dos usuários',
      icon: <ConfirmationNumberOutlined sx={{ fontSize: 48 }} />,
      path: '/admin/tickets',
      color: 'info.main',
      badge: pendingAdminTickets > 0 ? `${pendingAdminTickets} pendente${pendingAdminTickets > 1 ? 's' : ''}` : undefined,
    },
    {
      title: 'Usuários',
      description: 'Gerenciar usuários e criar novos',
      icon: <People sx={{ fontSize: 48 }} />,
      path: '/admin/users',
      color: 'secondary.main',
    },
    {
      title: 'Configurações',
      description: 'Controlar flags globais e liberações do sistema',
      icon: <ToggleOn sx={{ fontSize: 48 }} />,
      path: '/admin/system-settings',
      color: 'success.main',
    },
  ];

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
          <AdminPanelSettings
            sx={{ fontSize: 40, mr: 2, color: 'error.main' }}
          />
          <Typography variant="h4" component="h1" fontWeight="bold">
            Painel Administrativo
          </Typography>
        </Box>
        <Typography variant="body1" color="text.secondary">
          Gerencie organizações, códigos de acesso, usuários e configurações
        </Typography>
      </Box>

      <Grid container spacing={3} alignItems="stretch">
        {adminSections.map(section => (
          <Grid
            item
            xs={12}
            sm={6}
            md={6}
            lg={3}
            key={section.path}
            sx={{ display: 'flex' }}
          >
            <Card sx={{ width: '100%', height: '100%', display: 'flex' }}>
              <CardActionArea
                onClick={() => navigate(section.path)}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-start',
                  alignItems: 'stretch',
                  flexGrow: 1,
                }}
              >
                <CardContent
                  sx={{
                    textAlign: 'center',
                    py: 4,
                    px: 3,
                    flexGrow: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                  }}
                >
                  <Box
                    sx={{
                      color: section.color,
                      mb: 2,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {section.icon}
                  </Box>
                  <Typography variant="h6" component="h2" gutterBottom>
                    {section.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {section.description}
                  </Typography>
                  {'badge' in section && section.badge && (
                    <Chip
                      label={section.badge}
                      size="small"
                      color="warning"
                      sx={{ mt: 1.5, fontWeight: 600 }}
                    />
                  )}
                </CardContent>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Container>
  );
}
