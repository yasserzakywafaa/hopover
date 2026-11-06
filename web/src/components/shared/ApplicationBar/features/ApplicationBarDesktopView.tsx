import { Box, Button, Typography } from "@mui/material";
import { NAV_ITEMS, PREVIEW_SECTION_ID, PagesMatch } from "../ApplicationBar";

import { ArrowForward } from "@mui/icons-material";
import Logo from "../../Logo";
import SettingsMenuButton from "../../SettingsMenuButton";
import { useTranslation } from "react-i18next";

interface ApplicationBarDesktopViewParams {
  pagesMatch: PagesMatch;
  handleOnMenuItemClick: (id: string) => () => void;
}

const ApplicationBarDesktopView = (props: ApplicationBarDesktopViewParams) => {
  const { pagesMatch, handleOnMenuItemClick } = props;
  const { t } = useTranslation("common");

  const isActive = (id: string) =>
    (id === "pricing" && pagesMatch.isPricingPage) ||
    (id === "contact" && pagesMatch.isContactPage) ||
    (id === "blog" && pagesMatch.isBlogPage);

  return (
    <Box
      role="navigation"
      sx={{
        display: { xs: "none", md: "flex" },
        justifyContent: "space-between",
        alignItems: "center",
        width: "100%",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 3 }}>
        <Logo size={24} />

        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          {NAV_ITEMS.map((item) => (
            <Typography
              key={item.id}
              component="button"
              onClick={handleOnMenuItemClick(item.id)}
              sx={{
                background: "none",
                border: "none",
                cursor: "pointer",
                px: 1,
                py: 0.5,
                fontSize: "0.875rem",
                fontWeight: 500,
                color: isActive(item.id) ? "text.primary" : "text.secondary",
                transition: "color 120ms ease",
                "&:hover": { color: "text.primary" },
              }}
            >
              {t(item.labelKey)}
            </Typography>
          ))}
        </Box>
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
        <SettingsMenuButton />
        <Button
          color="primary"
          onClick={handleOnMenuItemClick(PREVIEW_SECTION_ID)}
          endIcon={<ArrowForward />}
        >
          {t("nav.cta")}
        </Button>
      </Box>
    </Box>
  );
};

export default ApplicationBarDesktopView;
