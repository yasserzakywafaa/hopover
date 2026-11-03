import { Box, Button, Typography } from "@mui/material";

import { ArrowForward } from "@mui/icons-material";
import { PREVIEW_SECTION_ID } from "../ApplicationBar/ApplicationBar";
import { routes } from "src/application/routes";
import { scrollToSection } from "@yasserzakywafaa/client-core/web";
import { trackEvent } from "src/shared/utils/ga4";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

interface Plan {
  name: string;
  price: string;
  limit: string;
  time: string;
  summary: string;
  features: string[];
  cta: string;
  highlight?: string;
}

/** Fixed-price tiers from the brief (§2). The last plan routes to contact. */
const PricingPlans = () => {
  const { t } = useTranslation("page");
  const navigate = useNavigate();
  const localizedPath = useLocalizedPath();
  const plans = t("pricing.plans", { returnObjects: true }) as Plan[];

  const handleClick = (index: number) => () => {
    trackEvent("pricing_plan_click", { plan: ["switch", "standard", "quote"][index] ?? String(index) });
    if (index === plans.length - 1) {
      navigate(localizedPath(routes.contact));
      return;
    }
    // Landing and niche pages have the form: scroll to it; elsewhere go home first.
    if (document.getElementById(PREVIEW_SECTION_ID)) scrollToSection(PREVIEW_SECTION_ID);
    else navigate(`${localizedPath(routes.features)}#${PREVIEW_SECTION_ID}`);
  };

  return (
    <Box>
      <Box
        sx={{
          px: "var(--pad)",
          py: 2,
          borderTop: "1px solid var(--line)",
          borderBottom: "1px solid var(--line)",
          bgcolor: "var(--surface-panel)",
          display: "flex",
          gap: 1.5,
          alignItems: "center",
        }}
      >
        <Box sx={{ width: 8, height: 8, bgcolor: "primary.main", flexShrink: 0 }} />
        <Typography variant="body2" sx={{ color: "text.primary" }}>
          {t("pricing.freeBanner")}
        </Typography>
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" } }}>
        {plans.map((plan, index) => (
          <Box
            key={plan.name}
            sx={{
              position: "relative",
              p: "var(--pad-cell)",
              display: "flex",
              flexDirection: "column",
              gap: 2,
              borderRight: { md: "1px solid var(--line)" },
              borderBottom: { xs: "1px solid var(--line)", md: 0 },
              "&:last-of-type": { borderRight: 0, borderBottom: 0 },
              ...(plan.highlight && { boxShadow: "inset 0 3px 0 var(--red)" }),
            }}
          >
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 1 }}>
              <Typography variant="label">{plan.name}</Typography>
              {plan.highlight && (
                <Typography variant="label" sx={{ color: "primary.main" }}>
                  {plan.highlight}
                </Typography>
              )}
            </Box>
            <Typography variant="display" component="p">
              {plan.price}
            </Typography>
            <Box>
              <Typography variant="body2" sx={{ color: "text.primary", fontWeight: 500 }}>
                {plan.limit}
              </Typography>
              <Typography variant="body2">{plan.time}</Typography>
            </Box>
            <Typography variant="body2">{plan.summary}</Typography>
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1, alignContent: "start", flexGrow: 1 }}>
              {plan.features.map((feature) => (
                <Typography component="li" variant="body2" key={feature} sx={{ display: "flex", gap: 1.25 }}>
                  <Box component="span" sx={{ color: "primary.main" }}>
                    ✓
                  </Box>
                  {feature}
                </Typography>
              ))}
            </Box>
            <Button
              color={plan.highlight ? "primary" : undefined}
              variant={plan.highlight ? "contained" : "outlined"}
              endIcon={<ArrowForward />}
              onClick={handleClick(index)}
              sx={{ width: "100%", justifyContent: "space-between" }}
            >
              {plan.cta}
            </Button>
          </Box>
        ))}
      </Box>

      <Box sx={{ p: "var(--pad)", borderTop: "1px solid var(--line)" }}>
        <Typography variant="body2" sx={{ color: "text.secondary", maxWidth: 720 }}>
          {t("pricing.anchors")}
        </Typography>
      </Box>
    </Box>
  );
};

export default PricingPlans;
