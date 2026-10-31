import { Box, Button, Drawer, IconButton, MenuItem, MenuList, Typography } from "@mui/material";
import { Close, MenuOutlined } from "@mui/icons-material";
import { NAV_ITEMS, PREVIEW_SECTION_ID, PagesMatch } from "../ApplicationBar";

import Logo from "../../Logo";
import SettingsMenuButton from "../../SettingsMenuButton";
import { useTranslation } from "react-i18next";

interface ApplicationBarMobileViewParams {
  pagesMatch: PagesMatch;
  isDrawerOpen: boolean;
  handleSetDrawer: (newState: boolean) => () => void;
  handleOnMenuItemClick: (id: string) => () => void;
}

const ApplicationBarMobileView = (props: ApplicationBarMobileViewParams) => {
  const { isDrawerOpen, handleSetDrawer, handleOnMenuItemClick } = props;
  const { t } = useTranslation("common");

  return (
    <Box
      sx={{
        display: { xs: "flex", md: "none" },
        justifyContent: "space-between",
        alignItems: "center",
        width: "100%",
      }}
    >
      <Logo size={22} />

      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Button
          size="small"
          color="primary"
          onClick={handleOnMenuItemClick(PREVIEW_SECTION_ID)}
        >
          {t("nav.ctaShort")}
        </Button>
        <IconButton
          aria-label={t("nav.openMenu")}
          onClick={handleSetDrawer(true)}
          sx={{ border: "1px solid", borderColor: "divider" }}
        >
          <MenuOutlined fontSize="small" />
        </IconButton>
      </Box>

      <Drawer anchor="right" open={isDrawerOpen} onClose={handleSetDrawer(false)}>
        <Box
          role="menu"
          sx={{
            display: "flex",
            flexDirection: "column",
            minWidth: "min(80vw, 320px)",
            height: "100%",
          }}
        >
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              px: "var(--pad)",
              minHeight: 56,
              borderBottom: "1px solid",
              borderColor: "divider",
            }}
          >
            <Logo size={22} onClick={handleOnMenuItemClick("home")} />
            <IconButton aria-label={t("close")} onClick={handleSetDrawer(false)}>
              <Close fontSize="small" />
            </IconButton>
          </Box>

          <MenuList disablePadding sx={{ flexGrow: 1 }}>
            {NAV_ITEMS.map((item) => (
              <MenuItem
                key={item.id}
                onClick={handleOnMenuItemClick(item.id)}
                sx={{
                  px: "var(--pad)",
                  py: 2,
                  borderBottom: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Typography variant="h5" component="span">
                  {t(item.labelKey)}
                </Typography>
              </MenuItem>
            ))}
          </MenuList>

          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              p: "var(--pad)",
              borderTop: "1px solid",
              borderColor: "divider",
            }}
          >
            <SettingsMenuButton />
            <Button color="primary" onClick={handleOnMenuItemClick(PREVIEW_SECTION_ID)}>
              {t("nav.cta")}
            </Button>
          </Box>
        </Box>
      </Drawer>
    </Box>
  );
};

export default ApplicationBarMobileView;
