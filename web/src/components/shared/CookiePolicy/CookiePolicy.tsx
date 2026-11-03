import { Box, Button, Link as MuiLink, Paper, Snackbar, Typography } from "@mui/material";

import { Trans, useTranslation } from "react-i18next";

import APP_CONSTANTS from "src/application/shared/app_constants";
import { routes } from "src/application/routes";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { Link as RouterLink } from "react-router-dom";
import { useState } from "react";

const CONSENT_KEY = APP_CONSTANTS.LOCAL_STORAGE.COOKIE_CONSENT;

const CookiePolicy = () => {
  const { t } = useTranslation("common");
  const localizedPath = useLocalizedPath();
  const [visible, setVisible] = useState(() => {
    try {
      return !localStorage.getItem(CONSENT_KEY);
    } catch {
      return true;
    }
  });

  // Google Consent Mode v2: the defaults are set in index.html; this records the choice.
  const choose = (choice: "accepted" | "declined") => () => {
    try {
      localStorage.setItem(CONSENT_KEY, choice);
    } catch {
      // Storage blocked: the choice still applies to this visit.
    }
    // client-core types gtag for js/config/event only; consent uses the same function.
    const gtag = window.gtag as unknown as ((...args: unknown[]) => void) | undefined;
    gtag?.("consent", "update", { analytics_storage: choice === "accepted" ? "granted" : "denied" });
    setVisible(false);
  };

  return (
    <Snackbar
      open={visible}
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      sx={{ maxWidth: { xs: "100%", sm: 420 }, left: { xs: 0 }, right: { xs: 0, sm: "auto" }, bottom: { xs: 0, sm: 16 } }}
    >
      <Paper
        sx={{
          p: 2,
          display: "flex",
          alignItems: "center",
          gap: 2,
          width: "100%",
          bgcolor: "background.default",
          border: "1px solid",
          borderColor: "divider",
          borderTop: "3px solid var(--red)",
        }}
      >
        <Typography
          variant="body2"
          sx={{ color: "text.secondary" }}
        >
          <Trans
            t={t}
            i18nKey="cookiePolicy.message"
            components={{
              privacyLink: (
                <MuiLink
                  component={RouterLink}
                  to={localizedPath(routes.privacyPolicy)}
                  underline="hover"
                  sx={{ color: "primary.main" }}
                />
              ),
            }}
          />
        </Typography>

        <Box sx={{ flexShrink: 0, display: "flex", flexDirection: "column", gap: 1 }}>
          <Button variant="contained" color="primary" size="small" onClick={choose("accepted")}>
            {t("cookiePolicy.ok")}
          </Button>
          <Button variant="text" size="small" onClick={choose("declined")} sx={{ color: "text.secondary" }}>
            {t("cookiePolicy.decline")}
          </Button>
        </Box>
      </Paper>
    </Snackbar>
  );
};

export default CookiePolicy;
