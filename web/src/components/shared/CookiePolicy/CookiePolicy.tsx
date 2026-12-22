import { Box, Button, Link as MuiLink, Paper, Snackbar, Typography } from "@mui/material";

import { Trans, useTranslation } from "react-i18next";

import APP_CONSTANTS from "src/application/shared/app_constants";
import { routes } from "src/application/routes";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { setGa4Consent, type Ga4ConsentChoice } from "@yasserzakywafaa/client-core/web/analytics";
import { Link as RouterLink } from "react-router-dom";
import { useEffect, useState } from "react";

const CONSENT_KEY = APP_CONSTANTS.LOCAL_STORAGE.COOKIE_CONSENT;

/** Settings → "Cookie choices" fires this to show the banner again. */
export const COOKIE_SETTINGS_EVENT = "hopover:cookie-settings";
export const openCookieSettings = () => window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT));

const CookiePolicy = () => {
  const { t } = useTranslation("common");
  const localizedPath = useLocalizedPath();
  // Hidden in the built HTML; shown after hydration when no choice is stored.
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(!localStorage.getItem(CONSENT_KEY));
    } catch {
      setVisible(true);
    }
    const open = () => setVisible(true);
    window.addEventListener(COOKIE_SETTINGS_EVENT, open);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, open);
  }, []);

  // Google Consent Mode v2 (client-core): stores the choice and updates analytics_storage at once.
  const choose = (choice: Ga4ConsentChoice) => () => {
    setGa4Consent(choice, CONSENT_KEY);
    setVisible(false);
  };

  return (
    <Snackbar
      open={visible}
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      sx={{ maxWidth: { xs: "100%", sm: 420 }, left: { xs: 0 }, right: { xs: 0, sm: "auto" }, bottom: { xs: 0, sm: 16 } }}
    >
      <Paper
        role="dialog"
        aria-label={t("cookiePolicy.title")}
        data-testid="cookie-banner"
        sx={{
          p: 2,
          display: "flex",
          flexDirection: "column",
          gap: 1.5,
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
                  underline="always"
                  sx={{ color: "var(--red-text)" }}
                />
              ),
            }}
          />
        </Typography>

        {/* Same size and weight: declining is as easy as accepting. */}
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
          <Button variant="outlined" color="inherit" size="small" onClick={choose("declined")} sx={{ justifyContent: "center" }}>
            {t("cookiePolicy.decline")}
          </Button>
          <Button variant="outlined" color="inherit" size="small" onClick={choose("accepted")} sx={{ justifyContent: "center" }}>
            {t("cookiePolicy.ok")}
          </Button>
        </Box>
      </Paper>
    </Snackbar>
  );
};

export default CookiePolicy;
