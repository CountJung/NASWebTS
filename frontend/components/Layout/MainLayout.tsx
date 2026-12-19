'use client';

import * as React from 'react';
import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import { useColorScheme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import List from '@mui/material/List';
import ListSubheader from '@mui/material/ListSubheader';
import Typography from '@mui/material/Typography';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Avatar from '@mui/material/Avatar';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import MenuIcon from '@mui/icons-material/Menu';
import FolderIcon from '@mui/icons-material/Folder';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import Brightness4Icon from '@mui/icons-material/Brightness4';
import Brightness7Icon from '@mui/icons-material/Brightness7';
import SettingsBrightnessIcon from '@mui/icons-material/SettingsBrightness';
import SettingsIcon from '@mui/icons-material/Settings';
import ArticleIcon from '@mui/icons-material/Article';
import LogoutIcon from '@mui/icons-material/Logout';
import StorageIcon from '@mui/icons-material/Storage';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types/user';

const drawerWidth = 240;
const publicPaths = ['/login', '/auth/callback'];

interface NavItem {
  text: string;
  icon: React.ReactNode;
  path: string;
}

const mainNav: NavItem[] = [
  { text: 'Files', icon: <FolderIcon />, path: '/' },
  { text: 'Recent', icon: <AccessTimeIcon />, path: '/recent' },
  { text: 'Trash', icon: <DeleteOutlineIcon />, path: '/trash' },
];

const adminNav: NavItem[] = [
  { text: 'Settings', icon: <SettingsIcon />, path: '/settings' },
  { text: 'Logs', icon: <ArticleIcon />, path: '/admin/logs' },
];

const isActive = (pathname: string, path: string) =>
  path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`);

function FullPageSpinner({ label }: { label: string }) {
  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}
    >
      <CircularProgress />
      <Typography color="text.secondary">{label}</Typography>
    </Box>
  );
}

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { mode, setMode } = useColorScheme();
  const { user, loading, logout } = useAuth();

  const [themeMenuAnchor, setThemeMenuAnchor] = React.useState<null | HTMLElement>(null);
  const [userMenuAnchor, setUserMenuAnchor] = React.useState<null | HTMLElement>(null);

  const isPublic = publicPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isAdmin = user?.role === UserRole.ADMIN;

  React.useEffect(() => {
    if (loading) return;

    if (user?.role === UserRole.BANNED) {
      logout('/login?error=banned');
      return;
    }

    if (!user && !isPublic) {
      logout(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [loading, user, pathname, isPublic, logout]);

  // Sign-in pages get the whole screen, without the app navigation.
  if (isPublic) {
    return <Box component="main">{children}</Box>;
  }

  // Don't render protected pages until we know who the user is; this avoids a burst of 401 errors.
  if (loading) return <FullPageSpinner label="Loading…" />;
  if (!user || user.role === UserRole.BANNED) return <FullPageSpinner label="Redirecting to sign in…" />;

  const sectionTitle =
    [...mainNav, ...adminNav].find((item) => isActive(pathname, item.path))?.text ?? 'Web NAS';

  const themeIcon =
    mode === 'dark' ? <Brightness4Icon /> : mode === 'light' ? <Brightness7Icon /> : <SettingsBrightnessIcon />;

  const renderNavItem = (item: NavItem) => {
    const selected = isActive(pathname, item.path);
    return (
      <ListItem key={item.path} disablePadding sx={{ px: 1 }}>
        <ListItemButton
          component={NextLink}
          href={item.path}
          selected={selected}
          aria-current={selected ? 'page' : undefined}
          onClick={() => setMobileOpen(false)}
          sx={{
            borderRadius: 2,
            '&.Mui-selected': { color: 'primary.main', '& .MuiListItemIcon-root': { color: 'primary.main' } },
          }}
        >
          <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
          <ListItemText primary={item.text} slotProps={{ primary: { fontWeight: selected ? 600 : 400 } }} />
        </ListItemButton>
      </ListItem>
    );
  };

  const drawerContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ gap: 1.5 }}>
        <StorageIcon color="primary" />
        <Typography variant="h6" noWrap component="div" sx={{ fontWeight: 700 }}>
          Web NAS
        </Typography>
      </Toolbar>
      <Divider />
      <List sx={{ pt: 1 }}>{mainNav.map(renderNavItem)}</List>
      {isAdmin && (
        <List subheader={<ListSubheader sx={{ bgcolor: 'transparent', lineHeight: '32px' }}>Admin</ListSubheader>}>
          {adminNav.map(renderNavItem)}
        </List>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)` },
          ml: { md: `${drawerWidth}px` },
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="Open navigation"
            edge="start"
            onClick={() => setMobileOpen(true)}
            sx={{ mr: 2, display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1, fontWeight: 600 }}>
            {sectionTitle}
          </Typography>

          <Tooltip title="Theme">
            <IconButton
              onClick={(e) => setThemeMenuAnchor(e.currentTarget)}
              color="inherit"
              aria-label="Change theme"
              aria-haspopup="menu"
            >
              {themeIcon}
            </IconButton>
          </Tooltip>
          <Menu anchorEl={themeMenuAnchor} open={Boolean(themeMenuAnchor)} onClose={() => setThemeMenuAnchor(null)}>
            {(
              [
                ['light', 'Light', <Brightness7Icon key="l" fontSize="small" />],
                ['dark', 'Dark', <Brightness4Icon key="d" fontSize="small" />],
                ['system', 'System', <SettingsBrightnessIcon key="s" fontSize="small" />],
              ] as const
            ).map(([value, label, icon]) => (
              <MenuItem
                key={value}
                selected={mode === value}
                onClick={() => {
                  setMode(value);
                  setThemeMenuAnchor(null);
                }}
              >
                <ListItemIcon>{icon}</ListItemIcon>
                {label}
              </MenuItem>
            ))}
          </Menu>

          <Tooltip title="Account">
            <IconButton
              onClick={(e) => setUserMenuAnchor(e.currentTarget)}
              size="small"
              sx={{ ml: 1 }}
              aria-label="Open account menu"
              aria-controls={userMenuAnchor ? 'account-menu' : undefined}
              aria-haspopup="menu"
              aria-expanded={userMenuAnchor ? 'true' : undefined}
            >
              <Avatar sx={{ width: 32, height: 32 }} src={user.picture} alt={user.name}>
                {user.name ? user.name.charAt(0) : '?'}
              </Avatar>
            </IconButton>
          </Tooltip>
          <Menu
            anchorEl={userMenuAnchor}
            id="account-menu"
            open={Boolean(userMenuAnchor)}
            onClose={() => setUserMenuAnchor(null)}
            onClick={() => setUserMenuAnchor(null)}
            transformOrigin={{ horizontal: 'right', vertical: 'top' }}
            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
          >
            <Box sx={{ px: 2, py: 1, maxWidth: 280 }}>
              <Typography variant="subtitle2" noWrap>
                {user.name}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {user.email}
              </Typography>
              <Chip label={user.role} size="small" sx={{ mt: 1, textTransform: 'capitalize' }} />
            </Box>
            <Divider />
            <MenuItem onClick={() => logout()}>
              <ListItemIcon>
                <LogoutIcon fontSize="small" />
              </ListItemIcon>
              Sign out
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }} aria-label="Main navigation">
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
        >
          {drawerContent}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
        >
          {drawerContent}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 2, sm: 3 },
          width: { md: `calc(100% - ${drawerWidth}px)` },
          bgcolor: 'background.default',
          color: 'text.primary',
          minHeight: '100vh',
        }}
      >
        <Toolbar />
        {children}
      </Box>
    </Box>
  );
}
