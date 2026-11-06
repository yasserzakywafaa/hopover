import { ArrowForward, LockOutlined } from "@mui/icons-material";
import { Box, Button, Link, Typography } from "@mui/material";
import { MoveOffer, PublicMove } from "src/shared/types/move";
import { SectionHead, mono } from "./ui";
import { useContactPath, useUsd } from "./helpers";
import { OriginalPrice } from "src/components/shared/Pricing/PricingPlans";

import { ErrorLine } from "./ui";
import { Link as RouterLink } from "react-router-dom";
import { useMoveStatusContext } from "../../store/Provider";
import { moveRef, trackEvent } from "src/shared/utils/ga4";
import { useState } from "react";
import { useTranslation } from "react-i18next";

/** Copy shared with the pricing page (`pricing.plans`: Starter, Growth, Scale, Larger stores). */
interface PlanCopy {
  name: string;
  originalPrice?: string;
  limit: string;
  time: string;
  features: string[];
}

const TIER_ORDER = ["starter", "growth", "scale"] as const;
const planIndex = (offer: MoveOffer) => ("quote" in offer ? TIER_ORDER.length : Math.max(0, TIER_ORDER.indexOf(offer.tier)));

/** Pay button, or the "Payments open soon" / quote fallbacks. */
const OfferAction = ({ move, token }: { move: PublicMove; token: string }) => {
  const { t } = useTranslation("page");
  const usd = useUsd();
  const contactPath = useContactPath();
  const { manager } = useMoveStatusContext();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const offer = move.offer as MoveOffer;
  const fullWidth = { width: "100%", justifyContent: "space-between" } as const;

  if ("quote" in offer)
    return (
      <Button
        component={RouterLink}
        to={contactPath}
        onClick={() => trackEvent("cta_click", { cta: "quote" })}
        color="primary"
        endIcon={<ArrowForward />}
        sx={fullWidth}
      >
        {t("move.offer.quoteCta")}
      </Button>
    );

  if (!move.paymentsEnabled)
    return (
      <Box>
        <Button disabled variant="outlined" sx={fullWidth}>
          {t("move.offer.soon")}
        </Button>
        <Typography variant="body2" sx={{ mt: 1.5 }}>
          {t("move.offer.soonBody")}{" "}
          <Link component={RouterLink} to={contactPath} underline="always" sx={{ color: "text.primary" }}>
            {t("move.offer.contact")}
          </Link>
        </Typography>
      </Box>
    );

  const pay = async () => {
    // GA4 recommended event: someone wants the full move and goes to pay.
    trackEvent("begin_checkout", { currency: "USD", value: offer.priceUsd, plan: offer.tier, move_ref: moveRef(token) });
    setBusy(true);
    setError(undefined);
    const result = await manager.handleCheckout(token);
    // On success the browser is leaving for Stripe: keep the button busy.
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
    }
  };

  return (
    <Box>
      <Button color="primary" loading={busy} loadingPosition="end" endIcon={<ArrowForward />} onClick={pay} sx={fullWidth}>
        {t("move.offer.pay", { price: usd(offer.priceUsd) })}
      </Button>
      <ErrorLine code={error} />
      <Typography variant="body2" sx={{ mt: 1.5, fontSize: 13, display: "flex", gap: 1, alignItems: "flex-start" }}>
        <LockOutlined sx={{ fontSize: 16, mt: "3px", flexShrink: 0 }} />
        {t("move.offer.secure")}
      </Typography>
    </Box>
  );
};

/** After the preview: the plan this store needs, and the way to pay for the full move. */
const OfferCard = ({ move, token }: { move: PublicMove; token: string }) => {
  const { t } = useTranslation("page");
  const usd = useUsd();
  const offer = move.offer;
  if (!offer) return null;
  const plans = t("pricing.plans", { returnObjects: true }) as PlanCopy[];
  const plan = plans[planIndex(offer)];
  const quote = "quote" in offer;

  return (
    <Box component="section" sx={{ borderBottom: "1px solid var(--line)" }}>
      <SectionHead
        accent
        label={t("move.offer.label")}
        title={quote ? t("move.offer.quoteTitle") : t("move.offer.title")}
        body={quote ? t("move.offer.quoteBody") : t("move.offer.body")}
      />
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0, 5fr) minmax(0, 7fr)" } }}>
        <Box sx={{ p: "var(--pad-cell)", borderTop: "1px solid var(--line)", boxShadow: "inset 0 3px 0 var(--red)", minWidth: 0 }}>
          <Typography variant="label" component="p">
            {plan?.name}
          </Typography>
          {!quote && offer.originalUsd > offer.priceUsd && (
            <Typography variant="label" component="p" sx={{ mt: 1.5, color: "var(--red)" }}>
              {t("pricing.launchPrice")}
            </Typography>
          )}
          <Box sx={{ mt: quote || !(offer.originalUsd > offer.priceUsd) ? 1.5 : 0.5, display: "flex", alignItems: "baseline", gap: 1.25, flexWrap: "wrap" }}>
            <Typography variant="display" component="p">
              {quote ? t("move.offer.quotePrice") : usd(offer.priceUsd)}
            </Typography>
            {!quote && offer.originalUsd > offer.priceUsd && <OriginalPrice>{usd(offer.originalUsd)}</OriginalPrice>}
          </Box>
          <Typography variant="body2" sx={{ mt: 1.5, color: "text.primary", fontWeight: 500 }}>
            {plan?.limit}
          </Typography>
          <Typography variant="body2">{plan?.time}</Typography>
          <Typography sx={{ ...mono, mt: 2.5, fontSize: 11, color: "text.secondary" }}>
            {t("move.offer.found", { count: offer.products, n: offer.products.toLocaleString() })}
          </Typography>
        </Box>
        <Box
          sx={{
            p: "var(--pad-cell)",
            borderTop: "1px solid var(--line)",
            borderLeft: { md: "1px solid var(--line)" },
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 3,
          }}
        >
          <Box>
            <Typography variant="label" component="p" sx={{ mb: 1.5 }}>
              {t("move.offer.included")}
            </Typography>
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
              {plan?.features.map((feature) => (
                <Typography component="li" variant="body2" key={feature} sx={{ display: "flex", gap: 1.25, color: "text.primary" }}>
                  <Box component="span" sx={{ color: "var(--red)" }}>
                    ✓
                  </Box>
                  {feature}
                </Typography>
              ))}
            </Box>
          </Box>
          <Box sx={{ mt: "auto" }}>
            <OfferAction move={move} token={token} />
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

export default OfferCard;
