import { Box, Link, Typography } from "@mui/material";

import { ArrowForward } from "@mui/icons-material";
import { Link as RouterLink } from "react-router-dom";
import { routes } from "src/application/routes";
import { trackEvent } from "src/shared/utils/ga4";
import { useLaunchOffer } from "src/shared/hooks/useLaunchOffer";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { useTranslation } from "react-i18next";

/**
 * "Free for the first 100 stores" strip linking to /free-migration (home page
 * and pricing). In the static HTML for crawlers; hidden once the API says the
 * offer is over.
 */
const FreeOfferNotice = ({ placement }: { placement: "home" | "pricing" }) => {
  const { t } = useTranslation("page");
  const localizedPath = useLocalizedPath();
  const { ended } = useLaunchOffer();
  if (ended) return null;

  return (
    <Box
      component="aside"
      data-testid="free-offer-notice"
      sx={{
        borderBottom: "1px solid var(--line)",
        borderLeft: "4px solid var(--red)",
        p: "var(--pad)",
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        alignItems: { md: "center" },
        justifyContent: "space-between",
        gap: 2,
      }}
    >
      <Box sx={{ maxWidth: 680 }}>
        <Typography variant="h4" component="h2">
          {t("freeMigration.notice.title")}
        </Typography>
        <Typography variant="body2" sx={{ mt: 1 }}>
          {t("freeMigration.notice.body")}
        </Typography>
      </Box>
      <Link
        component={RouterLink}
        to={localizedPath(routes.freeMigration)}
        onClick={() => trackEvent("cta_click", { cta: `free_offer_notice_${placement}` })}
        underline="always"
        sx={{ color: "text.primary", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 0.75, whiteSpace: "nowrap" }}
      >
        {t("freeMigration.notice.cta")}
        <ArrowForward fontSize="small" />
      </Link>
    </Box>
  );
};

export default FreeOfferNotice;
