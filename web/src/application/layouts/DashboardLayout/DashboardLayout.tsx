import {
  AppBar,
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  useMediaQuery,
} from "@mui/material";
import {
  DnsOutlined,
  GroupsOutlined,
  Menu as MenuIcon,
  PeopleOutlined,
  StorefrontOutlined,
  WorkOutlined,
} from "@mui/icons-material";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";

import DashboardBreadcrumbs from "./features/DashboardBreadcrumbs/DashboardBreadcrumbs";
import LiveRefreshHost from "src/shared/live/LiveRefreshHost";
import Logo, { LogoComponentEnum } from "src/components/shared/Logo";
import SettingsMenuButton from "src/components/shared/SettingsMenuButton";
import UserAccountButton from "src/components/shared/UserAccountButton";
import { DashboardSelectionProvider } from "./DashboardSelection";
import { routes } from "../../routes";

const DRAWER_WIDTH = 240;

const DashboardLayout = () => {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const theme = useTheme();
  const permanent = useMediaQuery(theme.breakpoints.up("md"));
  const [open, setOpen] = useState(false);

  const items = [
    { label: t("sidebar.moves"), path: routes.dashboard.moves, icon: <WorkOutlined /> },
    { label: t("sidebar.customers"), path: routes.dashboard.customers, icon: <PeopleOutlined /> },
    { label: t("sidebar.stores"), path: routes.dashboard.stores, icon: <StorefrontOutlined /> },
    { label: t("sidebar.jobs"), path: routes.dashboard.jobs, icon: <DnsOutlined /> },
    { label: t("sidebar.team"), path: routes.dashboard.team, icon: <GroupsOutlined /> },
  ];

  const drawer = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Toolbar sx={{ justifyContent: "center" }}>
        <Logo component={LogoComponentEnum.ANCHOR} size={28} />
      </Toolbar>
      <List sx={{ flexGrow: 1 }}>
        {items.map((item) => (
          <ListItemButton
            key={item.path}
            selected={pathname.startsWith(item.path)}
            onClick={() => { setOpen(false); navigate(item.path); }}
          >
            <ListItemIcon>{item.icon}</ListItemIcon>
            <ListItemText primary={item.label} />
          </ListItemButton>
        ))}
      </List>
      <Divider sx={{ mx: 2 }} />
      <Box sx={{ width: "100%", p: 2, display: "flex", alignItems: "center", gap: 1 }}>
        <UserAccountButton />
        <Box sx={{ marginInlineStart: "auto" }}>
          <SettingsMenuButton />
        </Box>
      </Box>
    </Box>
  );

  return (
    <DashboardSelectionProvider>
      <Box sx={{ display: "flex", minHeight: "100vh" }}>
        <LiveRefreshHost />
        <AppBar position="fixed" color="inherit" elevation={0} sx={{ borderBottom: "1px solid", borderColor: "divider", width: permanent ? `calc(100% - ${DRAWER_WIDTH}px)` : "100%", ml: permanent ? `${DRAWER_WIDTH}px` : 0 }}>
          <Toolbar>
            {!permanent && <IconButton onClick={() => setOpen(true)} sx={{ mr: 1 }}><MenuIcon /></IconButton>}
            <Box sx={{ flexGrow: 1 }}><DashboardBreadcrumbs /></Box>
          </Toolbar>
        </AppBar>
        <Drawer variant={permanent ? "permanent" : "temporary"} open={permanent || open} onClose={() => setOpen(false)} sx={{ width: DRAWER_WIDTH, "& .MuiDrawer-paper": { width: DRAWER_WIDTH, boxSizing: "border-box" } }}>
          {drawer}
        </Drawer>
        <Box component="main" sx={{ flexGrow: 1, p: 3, mt: 8, width: permanent ? `calc(100% - ${DRAWER_WIDTH}px)` : "100%" }}>
          <Outlet />
        </Box>
      </Box>
    </DashboardSelectionProvider>
  );
};

export default DashboardLayout;
