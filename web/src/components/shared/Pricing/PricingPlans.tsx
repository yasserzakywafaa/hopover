import { Box, Button, Typography } from "@mui/material";

import { ArrowForward } from "@mui/icons-material";
import { visuallyHidden } from "@mui/utils";
import { PREVIEW_SECTION_ID } from "../ApplicationBar/ApplicationBar";
import { routes } from "src/application/routes";
import { scrollToSection } from "@yasserzakywafaa/client-core/web";
import { trackEvent } from "src/shared/utils/ga4";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

/** Struck-through regular price; screen readers hear "regular price $99". */
export const OriginalPrice = ({ children }: { children: string }) => (
  <Typography component="s" variant="h4" sx={{ color: "text.secondary", fontWeight: 400, textDecorationThickness: "2px" }}>
    <Box component="span" sx={visuallyHidden}>
      Regular price{" "}
    </Box>
    {children}
  </Typography>
);

interface Plan {
  name: string;
  price: string;
  /** Struck-through price beside a launch price. */
  originalPrice?: string;
  limit: string;
  time: string;
  summary: string;
  features: string[];
  cta: string;
  highlight?: string;
}

/** Starter / Growth / Scale (same automated move, by product count) + the quote card, which routes to contact. */
const PricingPlans = () => {
  const { t } = useTranslation("page");
  const navigate = useNavigate();
  const localizedPath = useLocalizedPath();
  const plans = t("pricing.plans", { returnObjects: true }) as Plan[];

  const handleClick = (index: number) => () => {
    trackEvent("pricing_plan_click", { plan: ["starter", "growth", "scale", "quote"][index] ?? String(index) });
    if (index === plans.length - 1) {
      navigate(localizedPath(routes.contact));
      return;
    }
    // Landing and niche pages have the form: scroll to it; elsewhere go home first.
    if (document.getElementById(PREVIEW_SECTION_ID)) scrollToSection(PREVIEW_SECTION_ID);
    else navigate(`${localizedPath(routes.features)}#${PREVIEW_SECTION_ID}`);
  };

  // Every tier is the same automated move: the cards differ by product count only,
  // so what's included is listed once below them. The last plan is the quote row.
  const tiers = plans.slice(0, -1);
  const quote = plans[plans.length - 1];
  const tick = (
    <Box component="span" sx={{ color: "primary.main" }}>
      ✓
    </Box>
  );

  return (
    <Box>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: `repeat(${tiers.length}, minmax(0, 1fr))` }, borderTop: "1px solid var(--line)" }}>
        {tiers.map((plan, index) => (
          <Box
            key={plan.name}
            sx={{
              position: "relative",
              p: "var(--pad-cell)",
              display: "flex",
              flexDirection: "column",
              gap: 2,
              borderRight: { md: index < tiers.length - 1 ? "1px solid var(--line)" : 0 },
              borderBottom: { xs: index < tiers.length - 1 ? "1px solid var(--line)" : 0, md: 0 },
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
            <Box>
              {plan.originalPrice && (
                <Typography variant="label" component="p" sx={{ color: "primary.main", mb: 0.5 }}>
                  {t("pricing.launchPrice")}
                </Typography>
              )}
              <Box sx={{ display: "flex", alignItems: "baseline", gap: 1.25, flexWrap: "wrap" }}>
                <Typography variant="display" component="p">
                  {plan.price}
                </Typography>
                {plan.originalPrice && <OriginalPrice>{plan.originalPrice}</OriginalPrice>}
              </Box>
              <Typography variant="body2" sx={{ fontSize: 13, mt: 0.5 }}>
                {t("pricing.oneOff")}
              </Typography>
            </Box>
            <Box>
              <Typography variant="body2" sx={{ color: "text.primary", fontWeight: 500 }}>
                {plan.limit}
              </Typography>
              <Typography variant="body2">{plan.time}</Typography>
            </Box>
            <Typography variant="body2" sx={{ flexGrow: 1 }}>
              {plan.summary}
            </Typography>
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

      {tiers[0] && (
        <Box sx={{ p: "var(--pad-cell)", borderTop: "1px solid var(--line)", bgcolor: "var(--surface-panel)" }}>
          <Typography variant="label" component="p" sx={{ mb: 1.5 }}>
            {t("pricing.everyPlan")}
          </Typography>
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" }, gap: "8px 32px" }}>
            {tiers[0].features.map((feature) => (
              <Typography component="li" variant="body2" key={feature} sx={{ display: "flex", gap: 1.25, color: "text.primary" }}>
                {tick}
                {feature}
              </Typography>
            ))}
          </Box>
        </Box>
      )}

      {quote && (
        <Box
          sx={{
            p: "var(--pad-cell)",
            borderTop: "1px solid var(--line)",
            display: "grid",
            gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 3fr) minmax(0, 4fr) minmax(0, 3fr)" },
            gap: { xs: 2, md: 4 },
            alignItems: "center",
          }}
        >
          <Box>
            <Typography variant="label" component="p">
              {quote.name}
            </Typography>
            <Typography variant="h3" component="p" sx={{ mt: 1 }}>
              {quote.price}
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.5, color: "text.primary", fontWeight: 500 }}>
              {quote.limit}
            </Typography>
          </Box>
          <Box>
            <Typography variant="body2">{quote.summary}</Typography>
            <Box component="ul" sx={{ listStyle: "none", m: 0, mt: 1, p: 0, display: "grid", gap: 0.5 }}>
              {quote.features.map((feature) => (
                <Typography component="li" variant="body2" key={feature} sx={{ display: "flex", gap: 1.25 }}>
                  {tick}
                  {feature}
                </Typography>
              ))}
            </Box>
          </Box>
          <Button variant="outlined" endIcon={<ArrowForward />} onClick={handleClick(plans.length - 1)} sx={{ width: "100%", justifyContent: "space-between" }}>
            {quote.cta}
          </Button>
        </Box>
      )}

      <Box sx={{ p: "var(--pad)", borderTop: "1px solid var(--line)" }}>
        <Typography variant="body2" sx={{ color: "text.secondary", maxWidth: 720 }}>
          {t("pricing.anchors")}
        </Typography>
      </Box>
    </Box>
  );
};

export default PricingPlans;
