import { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Drawer,
  AppBar,
  Toolbar,
  List,
  Typography,
  Divider,
  IconButton,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Avatar,
  Menu,
  MenuItem,
  Tooltip,
  useMediaQuery,
  useTheme,
  Button,
  CircularProgress,
  Paper,
  BottomNavigation,
  BottomNavigationAction,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DashboardIcon from '@mui/icons-material/Dashboard';
import AssessmentIcon from '@mui/icons-material/Assessment';
import ReceivablesIcon from '@mui/icons-material/Receipt';
import PayablesIcon from '@mui/icons-material/Payment';
import PaymentsIcon from '@mui/icons-material/AccountBalance';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import DebtorsIcon from '@mui/icons-material/People';
import VendorsIcon from '@mui/icons-material/Business';
import CategoriesIcon from '@mui/icons-material/Category';
import TagsIcon from '@mui/icons-material/LocalOffer';
import UsersIcon from '@mui/icons-material/Person';
import LogoutIcon from '@mui/icons-material/Logout';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import AdminIcon from '@mui/icons-material/AdminPanelSettings';
import BusinessIcon from '@mui/icons-material/Business';
import LockIcon from '@mui/icons-material/Lock';
import SettingsIcon from '@mui/icons-material/Settings';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import MoreIcon from '@mui/icons-material/MoreHoriz';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import { useAuthStore } from '@/lib/stores/authStore';
import { useUIStore } from '@/lib/stores/uiStore';
import { useGoogleCalendarIntegration } from '@/features/integrations/hooks/useGoogleCalendarIntegration';
import { useOrganizationSettings } from '@/features/organization/hooks/useOrganizationSettings';
import { useMyTicketsSummary } from '@/features/tickets/hooks/useTickets';
import { api } from '@/lib/api';
import { preloadRoute } from '@/lib/routing/routeModules';
import { OrganizationSwitcher } from '../OrganizationSwitcher';
import { NavigationProgressBar } from '../NavigationProgressBar';
import { RouteContentBoundary } from '../RouteContentBoundary';
import { NotificationCenter } from '@/features/notifications/components/NotificationCenter';

const drawerWidth = 260;

const menuItems = [
  { text: 'Dashboard', icon: <DashboardIcon />, path: '/dashboard' },
  { text: 'Relatórios', icon: <AssessmentIcon />, path: '/reports' },
  { text: 'Contas a Pagar', icon: <PayablesIcon />, path: '/payables' },
  { text: 'Contas a Receber', icon: <ReceivablesIcon />, path: '/receivables' },
  { text: 'Pagamentos', icon: <PaymentsIcon />, path: '/payments' },
  {
    text: 'Agenda',
    icon: <CalendarMonthIcon />,
    path: '/appointments',
    feature: 'scheduling' as const,
  },
  {
    text: 'Cadastro em Lote',
    icon: <CloudUploadIcon />,
    path: '/batch-import',
  },
  { divider: true, key: 'divider-1' },
  { text: 'Clientes', icon: <DebtorsIcon />, path: '/customers' },
  { text: 'Fornecedores', icon: <VendorsIcon />, path: '/vendors' },
  { text: 'Categorias', icon: <CategoriesIcon />, path: '/categories' },
  { text: 'Tags', icon: <TagsIcon />, path: '/tags' },
  {
    text: 'Google Calendar',
    icon: <EventAvailableIcon />,
    path: '/integrations',
  },
  {
    text: 'Meus Tickets',
    icon: <ConfirmationNumberOutlinedIcon />,
    path: '/tickets',
  },
  { divider: true, key: 'divider-2' },
  {
    text: 'Usuários',
    icon: <UsersIcon />,
    path: '/users',
    roles: ['OWNER', 'ADMIN'],
  },
  {
    text: 'Configurações',
    icon: <SettingsIcon />,
    path: '/organization-settings',
    roles: ['OWNER', 'ADMIN'],
  },
];

const mobilePrimaryPaths = new Set([
  '/dashboard',
  '/payables',
  '/receivables',
  '/payments',
]);

const routeTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/reports': 'Relatórios',
  '/payables': 'Contas a Pagar',
  '/receivables': 'Contas a Receber',
  '/payments': 'Pagamentos',
  '/appointments': 'Agenda',
  '/batch-import': 'Cadastro em Lote',
  '/customers': 'Clientes',
  '/vendors': 'Fornecedores',
  '/categories': 'Categorias',
  '/tags': 'Tags',
  '/users': 'Usuários',
  '/organization-settings': 'Configurações',
  '/integrations': 'Google Calendar',
  '/tickets': 'Meus Tickets',
  '/admin': 'Painel Admin',
  '/change-password': 'Alterar Senha',
};

const resolveRouteTitle = (pathname: string): string => {
  if (routeTitles[pathname]) {
    return routeTitles[pathname];
  }
  const matchedPrefix = Object.keys(routeTitles).find(route =>
    pathname.startsWith(`${route}/`)
  );
  return matchedPrefix ? routeTitles[matchedPrefix] : 'PayTrack';
};

export function MainLayout() {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const { user, logout } = useAuthStore();
  const { sidebarOpen, toggleSidebar, themeMode, toggleThemeMode } =
    useUIStore();
  const { data: calendarStatus } = useGoogleCalendarIntegration(Boolean(user));
  const { data: orgSettings } = useOrganizationSettings(
    Boolean(user?.currentOrganization)
  );
  const { data: ticketsSummary } = useMyTicketsSummary(Boolean(user));
  const needsCalendarReauth = calendarStatus?.status === 'REAUTH_REQUIRED';
  const waitingTicketReplies = ticketsSummary?.waitingUserReplyCount ?? 0;

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [orgSwitcherOpen, setOrgSwitcherOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isRouteLoading, setIsRouteLoading] = useState(false);

  const handleProfileMenu = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleCloseMenu = () => {
    setAnchorEl(null);
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Erro ao fazer logout:', error);
    } finally {
      logout();
      navigate('/login');
    }
  };

  const handleAdminPanel = () => {
    handleCloseMenu();
    navigate('/admin');
  };

  const handleChangePassword = () => {
    handleCloseMenu();
    navigate('/change-password');
  };

  const handleOrganizationSettings = () => {
    handleCloseMenu();
    navigate('/organization-settings');
  };

  const handleIntegrations = () => {
    handleCloseMenu();
    navigate('/integrations');
  };

  const handleOrganizationSwitcher = () => {
    handleCloseMenu();
    setOrgSwitcherOpen(true);
  };

  const handleCloseOrgSwitcher = () => {
    setOrgSwitcherOpen(false);
  };

  const handleNavigation = (path: string) => {
    navigate(path);
    if (isMobile) {
      setMobileDrawerOpen(false);
    }
  };

  const handleToggleDrawer = () => {
    if (isMobile) {
      setMobileDrawerOpen(prev => !prev);
      return;
    }
    toggleSidebar();
  };

  const filteredMenuItems = menuItems.filter(item => {
    if ('feature' in item && item.feature === 'scheduling') {
      return Boolean(orgSettings?.schedulingEnabled);
    }
    if ('roles' in item && item.roles) {
      return item.roles.includes(user?.currentOrganization?.role || '');
    }
    return true;
  });

  const currentRouteTitle = resolveRouteTitle(location.pathname);

  const bottomNavValue = (() => {
    if (isMobile && mobileDrawerOpen) {
      return 'more';
    }
    if (mobilePrimaryPaths.has(location.pathname)) {
      return location.pathname;
    }
    return 'more';
  })();

  const handleBottomNavChange = (_: React.SyntheticEvent, newValue: string) => {
    if (newValue === 'more') {
      setMobileDrawerOpen(prev => !prev);
      return;
    }
    handleNavigation(newValue);
  };

  const drawer = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Toolbar
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
        }}
      >
        <Typography
          variant="h6"
          noWrap
          component="div"
          color="primary"
          fontWeight="bold"
        >
          PayTrack
        </Typography>
        {!isMobile && (
          <IconButton onClick={toggleSidebar} size="small">
            <ChevronLeftIcon />
          </IconButton>
        )}
      </Toolbar>
      <Divider />
      <List sx={{ flex: 1, pt: 1 }}>
        {filteredMenuItems.map((item, index) => {
          if ('divider' in item) {
            return (
              <Divider key={item.key || `divider-${index}`} sx={{ my: 1 }} />
            );
          }

          const isSelected =
            location.pathname === item.path ||
            (item.path === '/reports' &&
              location.pathname.startsWith('/reports/')) ||
            (item.path === '/tickets' &&
              location.pathname.startsWith('/tickets/'));

          return (
            <ListItem key={item.text} disablePadding sx={{ px: 1 }}>
              <ListItemButton
                selected={isSelected}
                onClick={() => handleNavigation(item.path)}
                onMouseEnter={() => preloadRoute(item.path)}
                onFocus={() => preloadRoute(item.path)}
                onTouchStart={() => preloadRoute(item.path)}
                sx={{
                  borderRadius: 1,
                  mb: 0.5,
                  '&.Mui-selected': {
                    backgroundColor: 'primary.main',
                    color: 'primary.contrastText',
                    '&:hover': {
                      backgroundColor: 'primary.dark',
                    },
                    '& .MuiListItemIcon-root': {
                      color: 'primary.contrastText',
                    },
                  },
                }}
              >
                <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
                <ListItemText primary={item.text} />
                {item.path === '/integrations' && needsCalendarReauth && (
                  <Box
                    aria-label="Reconexão necessária"
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      bgcolor: 'warning.main',
                      ml: 1,
                      flexShrink: 0,
                    }}
                  />
                )}
                {item.path === '/tickets' && waitingTicketReplies > 0 && (
                  <Box
                    aria-label={`${waitingTicketReplies} ticket(s) aguardando sua réplica`}
                    sx={{
                      minWidth: 20,
                      height: 20,
                      px: 0.75,
                      borderRadius: '999px',
                      bgcolor: isSelected ? 'primary.contrastText' : 'warning.main',
                      color: isSelected ? 'primary.main' : 'warning.contrastText',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      ml: 1,
                      flexShrink: 0,
                    }}
                  >
                    {waitingTicketReplies}
                  </Box>
                )}
                {isSelected && isRouteLoading && (
                  <CircularProgress
                    size={16}
                    thickness={5}
                    color="inherit"
                    aria-hidden="true"
                    sx={{ ml: 1, flexShrink: 0 }}
                  />
                )}
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>
      <Divider />
      <Box sx={{ p: 2 }}>
        <Button
          fullWidth
          variant="outlined"
          size="small"
          startIcon={<BusinessIcon />}
          onClick={handleOrganizationSwitcher}
          disabled={(user?.availableOrganizations?.length || 0) <= 1}
          sx={{
            justifyContent: 'flex-start',
            textTransform: 'none',
            borderColor: 'divider',
            color: 'text.secondary',
            '&:hover': {
              borderColor: 'primary.main',
              color: 'primary.main',
            },
          }}
        >
          <Typography
            variant="caption"
            noWrap
            sx={{ flex: 1, textAlign: 'left' }}
          >
            {user?.currentOrganization?.name || 'Sem organização'}
          </Typography>
        </Button>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar
        position="fixed"
        sx={{
          width: { md: sidebarOpen ? `calc(100% - ${drawerWidth}px)` : '100%' },
          ml: { md: sidebarOpen ? `${drawerWidth}px` : 0 },
          transition: theme.transitions.create(['margin', 'width'], {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.leavingScreen,
          }),
        }}
        elevation={0}
        color="inherit"
      >
        <Toolbar
          sx={{
            borderBottom: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleToggleDrawer}
            sx={{ mr: { xs: 1, md: 2 } }}
          >
            <MenuIcon />
          </IconButton>

          <Typography
            variant="h6"
            noWrap
            component="div"
            sx={{
              display: { xs: 'block', md: 'none' },
              flexGrow: 1,
              minWidth: 0,
              fontSize: '1.05rem',
              fontWeight: 600,
            }}
          >
            {currentRouteTitle}
          </Typography>

          <Box sx={{ flexGrow: 1, display: { xs: 'none', md: 'block' } }} />

          <NotificationCenter />

          <Tooltip title={themeMode === 'dark' ? 'Modo claro' : 'Modo escuro'}>
            <IconButton
              onClick={toggleThemeMode}
              color="inherit"
              sx={{ mr: { xs: 0.5, md: 1 } }}
            >
              {themeMode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}
            </IconButton>
          </Tooltip>

          <Tooltip title="Perfil">
            <IconButton
              onClick={handleProfileMenu}
              size="small"
              sx={{ ml: { xs: 0.5, md: 2 } }}
            >
              <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main' }}>
                {user?.name?.charAt(0).toUpperCase()}
              </Avatar>
            </IconButton>
          </Tooltip>
          <Menu
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={handleCloseMenu}
            transformOrigin={{ horizontal: 'right', vertical: 'top' }}
            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
          >
            <Box sx={{ px: 2, py: 1 }}>
              <Typography variant="subtitle2">{user?.name}</Typography>
              <Typography variant="caption" color="text.secondary">
                {user?.email}
              </Typography>
            </Box>
            <Divider />
            {(user?.availableOrganizations?.length || 0) > 1 && (
              <>
                <MenuItem onClick={handleOrganizationSwitcher}>
                  <ListItemIcon>
                    <BusinessIcon fontSize="small" />
                  </ListItemIcon>
                  Trocar Organização
                </MenuItem>
                <Divider />
              </>
            )}
            {user?.isSystemAdmin && (
              <>
                <MenuItem onClick={handleAdminPanel}>
                  <ListItemIcon>
                    <AdminIcon fontSize="small" />
                  </ListItemIcon>
                  Painel Admin
                </MenuItem>
                <Divider />
              </>
            )}
            <MenuItem onClick={handleIntegrations}>
              <ListItemIcon>
                <EventAvailableIcon fontSize="small" />
              </ListItemIcon>
              Google Calendar
              {needsCalendarReauth && (
                <Box
                  aria-label="Reconexão necessária"
                  sx={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    bgcolor: 'warning.main',
                    ml: 1.5,
                    flexShrink: 0,
                  }}
                />
              )}
            </MenuItem>
            <MenuItem onClick={handleChangePassword}>
              <ListItemIcon>
                <LockIcon fontSize="small" />
              </ListItemIcon>
              Alterar Senha
            </MenuItem>
            <MenuItem onClick={handleOrganizationSettings}>
              <ListItemIcon>
                <BusinessIcon fontSize="small" />
              </ListItemIcon>
              Config. Organização
            </MenuItem>
            <Divider />
            <MenuItem onClick={handleLogout}>
              <ListItemIcon>
                <LogoutIcon fontSize="small" />
              </ListItemIcon>
              Sair
            </MenuItem>
          </Menu>
        </Toolbar>
        <NavigationProgressBar isRouteLoading={isRouteLoading} />
      </AppBar>

      <Box
        component="nav"
        sx={{
          width: { md: sidebarOpen ? drawerWidth : 0 },
          flexShrink: { md: 0 },
        }}
      >
        <Drawer
          variant="temporary"
          open={isMobile && mobileDrawerOpen}
          onClose={() => setMobileDrawerOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
            },
          }}
        >
          {drawer}
        </Drawer>

        {/* Desktop drawer */}
        <Drawer
          variant="persistent"
          open={sidebarOpen}
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
              borderRight: 1,
              borderColor: 'divider',
            },
          }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          p: { xs: 1.5, sm: 2, md: 3 },
          pb: { xs: 'calc(72px + env(safe-area-inset-bottom))', md: 3 },
          width: { md: sidebarOpen ? `calc(100% - ${drawerWidth}px)` : '100%' },
          transition: theme.transitions.create(['margin', 'width'], {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.leavingScreen,
          }),
          mt: { xs: '56px', sm: '64px' },
          minHeight: {
            xs: 'calc(100vh - 56px)',
            sm: 'calc(100vh - 64px)',
          },
          bgcolor: 'background.default',
        }}
      >
        <RouteContentBoundary
          routeKey={location.pathname}
          routeTitle={currentRouteTitle}
          onLoadingChange={setIsRouteLoading}
        >
          <Outlet />
        </RouteContentBoundary>
      </Box>

      <Paper
        component="nav"
        aria-label="Navegação principal mobile"
        elevation={3}
        sx={{
          display: { xs: 'block', md: 'none' },
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: theme.zIndex.appBar,
          borderTop: 1,
          borderColor: 'divider',
          borderRadius: 0,
          paddingBottom: 'env(safe-area-inset-bottom)',
          bgcolor: 'background.paper',
        }}
      >
        <BottomNavigation
          showLabels
          value={bottomNavValue}
          onChange={handleBottomNavChange}
          sx={{
            height: 60,
            bgcolor: 'transparent',
            '& .MuiBottomNavigationAction-root': {
              minWidth: 0,
              px: 0.5,
              py: 0.75,
            },
            '& .MuiBottomNavigationAction-label': {
              fontSize: '0.7rem',
              mt: 0.25,
              '&.Mui-selected': {
                fontSize: '0.7rem',
                fontWeight: 600,
              },
            },
          }}
        >
          <BottomNavigationAction
            label="Dashboard"
            value="/dashboard"
            icon={<DashboardIcon fontSize="small" />}
            onMouseEnter={() => preloadRoute('/dashboard')}
            onFocus={() => preloadRoute('/dashboard')}
            onTouchStart={() => preloadRoute('/dashboard')}
          />
          <BottomNavigationAction
            label="Pagar"
            value="/payables"
            icon={<PayablesIcon fontSize="small" />}
            onMouseEnter={() => preloadRoute('/payables')}
            onFocus={() => preloadRoute('/payables')}
            onTouchStart={() => preloadRoute('/payables')}
          />
          <BottomNavigationAction
            label="Receber"
            value="/receivables"
            icon={<ReceivablesIcon fontSize="small" />}
            onMouseEnter={() => preloadRoute('/receivables')}
            onFocus={() => preloadRoute('/receivables')}
            onTouchStart={() => preloadRoute('/receivables')}
          />
          <BottomNavigationAction
            label="Pagamentos"
            value="/payments"
            icon={<PaymentsIcon fontSize="small" />}
            onMouseEnter={() => preloadRoute('/payments')}
            onFocus={() => preloadRoute('/payments')}
            onTouchStart={() => preloadRoute('/payments')}
          />
          <BottomNavigationAction
            label="Mais"
            value="more"
            icon={<MoreIcon fontSize="small" />}
          />
        </BottomNavigation>
      </Paper>

      {orgSwitcherOpen && (
        <OrganizationSwitcher onClose={handleCloseOrgSwitcher} />
      )}
    </Box>
  );
}
