import { Box, IconButton, Link, Typography } from "@mui/material";
import { useEffect, useState } from "react";

import { Close } from "@mui/icons-material";
import { PREVIEW_SECTION_ID } from "../ApplicationBar/ApplicationBar";
import { Link as RouterLink } from "react-router-dom";
import { localizedPath } from "src/i18n/localeConfig";
import { routes } from "src/application/routes";
import { trackEvent } from "src/shared/utils/ga4";
import { useLaunchOffer } from "src/shared/hooks/useLaunchOffer";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

const DISMISS_KEY = "hopover_launch_banner_dismissed";

const readDismissed = () => {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * Site-wide strip above the header while the launch offer has spots left:
 * "Launch offer: your move is free · 63 of 100 left". Hidden on private move
 * pages (their offer card says it) and once closed.
 */
const LaunchBanner = () => {
  const { t, i18n } = useTranslation("common");
  const { offer } = useLaunchOffer();
  const { pathname } = useLocation();
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => setDismissed(readDismissed()), []);

  if (!offer || dismissed || pathname.startsWith("/m/")) return null;

  const close = () => {
    setDismissed(true);
    trackEvent("promo_banner_dismiss", { promo: "launch" });
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Storage blocked: hidden for this page view only.
    }
  };

  return (
    <Box
      role="region"
      aria-label={t("launchBanner.aria")}
      data-testid="launch-banner"
      sx={{
        bgcolor: "var(--red)",
        color: "#fff",
        px: 2,
        py: 1,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 1.5,
      }}
    >
      <Typography
        variant="body2"
        sx={{ color: "inherit", fontWeight: 500, textAlign: "center", lineHeight: 1.4, "& .launch-banner-break": { display: { xs: "inline", md: "none" } } }}
      >
        <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
          {t("launchBanner.text", { max: offer.freeMaxProducts.toLocaleString(i18n.resolvedLanguage) })}
        </Box>
        <Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>
          {t("launchBanner.textShort")}
        </Box>
        <Box component="span" sx={{ fontFamily: "'Geist Mono', monospace", whiteSpace: "nowrap", mx: 1 }}>
          · {t("launchBanner.left", { remaining: offer.remaining, limit: offer.limit })}
        </Box>
        <br className="launch-banner-break" />
        <Link
          component={RouterLink}
          to={`${localizedPath(routes.features, i18n.resolvedLanguage)}#${PREVIEW_SECTION_ID}`}
          onClick={() => trackEvent("promo_banner_click", { promo: "launch", remaining: offer.remaining })}
          underline="always"
          sx={{ color: "inherit", fontWeight: 600, whiteSpace: "nowrap" }}
        >
          {t("launchBanner.cta")}
        </Link>
      </Typography>
      <IconButton size="small" onClick={close} aria-label={t("launchBanner.close")} sx={{ color: "inherit", p: 0.25 }}>
        <Close fontSize="small" />
      </IconButton>
    </Box>
  );
};

export default LaunchBanner;
