import { Box, ListItemIcon, Typography } from "@mui/material";
import { LogoutOutlined } from "@mui/icons-material";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import ProfileAvatar from "./ProfileAvatar";
import { primaryColor } from "src/application/shared/themes";
import { routes } from "src/application/routes";
import { useApplicationContext } from "src/application/store/Provider";

const UserAccountButton = () => {
  const navigate = useNavigate();
  const { t } = useTranslation("common");
  const { store: { state }, manager: { handleLogout } } = useApplicationContext();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const user = state.auth.user;
  if (!user) return null;

  const label = user.name?.givenName || user.email || user.phoneNumber || "";
  const open = Boolean(anchor);
  const hover = {
    "&:hover": {
      "& .MuiTypography-root, & .MuiSvgIcon-root": { color: primaryColor },
    },
  };

  return (
    <>
      <Box
        id="user-account-button"
        aria-haspopup="true"
        aria-expanded={open ? "true" : undefined}
        aria-controls={open ? "user-account-menu" : undefined}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{ display: "flex", alignItems: "center", cursor: "pointer", minWidth: 0 }}
      >
        <ProfileAvatar user={user} size={25} />
        <Typography
          variant="body1"
          sx={{
            marginInlineStart: 1,
            maxWidth: 100,
            overflow: "hidden",
            whiteSpace: "nowrap",
            textOverflow: "ellipsis",
            color: "text.primary",
            "&:hover": { color: primaryColor },
          }}
        >
          {label}
        </Typography>
      </Box>
      <Menu
        open={open}
        anchorEl={anchor}
        disableScrollLock
        id="user-account-menu"
        slotProps={{ list: { "aria-labelledby": "user-account-button" } }}
        onClose={() => setAnchor(null)}
      >
        <MenuItem
          sx={hover}
          onClick={() => {
            setAnchor(null);
            handleLogout().then(() => navigate(routes.auth.login));
          }}
        >
          <ListItemIcon>
            <LogoutOutlined fontSize="medium" color="error" sx={{ mr: 1 }} />
          </ListItemIcon>
          <Typography variant="body1" color="error">{t("settings.logout")}</Typography>
        </MenuItem>
      </Menu>
    </>
  );
};

export default UserAccountButton;
