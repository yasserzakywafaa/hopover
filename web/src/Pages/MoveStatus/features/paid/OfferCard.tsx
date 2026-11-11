import { ArrowForward, LockOutlined } from "@mui/icons-material";
import { Box, Button, Checkbox, FormControlLabel, Link, Typography } from "@mui/material";
import { LaunchOffer, useLaunchOffer } from "src/shared/hooks/useLaunchOffer";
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

/** Launch offer: agree to a short testimonial, then take a free spot (the page then shows the checklist). */
const FreeClaimAction = ({ token, onGone }: { token: string; onGone: () => void }) => {
  const { t } = useTranslation("page");
  const { manager } = useMoveStatusContext();
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const claim = async () => {
    if (!agree) return setError("testimonial_required");
    setBusy(true);
    setError(undefined);
    const result = await manager.handleClaimFree(token);
    setBusy(false);
    if (result.ok) return trackEvent("free_move_claim", { promo: "launch", plan: "starter", move_ref: moveRef(token) });
    setError(result.error);
    // No spots left (or the offer ended): the card falls back to the paid offer.
    if (result.error === "sold_out" || result.error === "offer_closed") onGone();
  };
  return (
    <Box>
      <FormControlLabel
        control={<Checkbox checked={agree} onChange={(e) => setAgree(e.target.checked)} size="small" />}
        label={<Typography variant="body2">{t("move.offer.freeAgree")}</Typography>}
        sx={{ alignItems: "flex-start", mb: 2, ml: 0, "& .MuiCheckbox-root": { p: 0.25, mr: 1.25 } }}
      />
      <Button color="primary" loading={busy} loadingPosition="end" endIcon={<ArrowForward />} onClick={claim} sx={{ width: "100%", justifyContent: "space-between" }}>
        {t("move.offer.freeClaim")}
      </Button>
      <ErrorLine code={error} />
      <Typography variant="body2" sx={{ mt: 1.5, fontSize: 13 }}>
        {t("move.offer.freeHold")}
      </Typography>
    </Box>
  );
};

/** Pay button, or the "Payments open soon" / quote fallbacks. */
const OfferAction = ({ move, token, priceUsd }: { move: PublicMove; token: string; priceUsd?: number }) => {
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
    trackEvent("begin_checkout", { currency: "USD", value: priceUsd ?? offer.priceUsd, plan: offer.tier, move_ref: moveRef(token) });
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
        {t("move.offer.pay", { price: usd(priceUsd ?? offer.priceUsd) })}
      </Button>
      <ErrorLine code={error} />
      <Typography variant="body2" sx={{ mt: 1.5, fontSize: 13, display: "flex", gap: 1, alignItems: "flex-start" }}>
        <LockOutlined sx={{ fontSize: 16, mt: "3px", flexShrink: 0 }} />
        {t("move.offer.secure")}
      </Typography>
    </Box>
  );
};

/** Launch offer for this store: free (Starter size), a discount (bigger plans), or nothing. Mirrors the server (FREE_LAUNCH.md). */
export const launchDeal = (offer: MoveOffer, launch: LaunchOffer | null): { free: boolean; discountUsd: number } => {
  if (!launch?.active || "quote" in offer) return { free: false, discountUsd: 0 };
  if (offer.tier === "starter") return { free: true, discountUsd: 0 };
  return { free: false, discountUsd: launch.discountUsd };
};

/** After the preview: the plan this store needs, and the way to pay (or claim a free spot) for the full move. */
const OfferCard = ({ move, token }: { move: PublicMove; token: string }) => {
  const { t } = useTranslation("page");
  const usd = useUsd();
  const { offer: launch, refresh } = useLaunchOffer();
  const offer = move.offer;
  if (!offer) return null;
  const plans = t("pricing.plans", { returnObjects: true }) as PlanCopy[];
  const plan = plans[planIndex(offer)];
  const quote = "quote" in offer;
  const deal = launchDeal(offer, launch);
  // What the reader pays, and the struck-through price beside it.
  const price = quote ? 0 : deal.free ? 0 : offer.priceUsd - deal.discountUsd;
  const was = quote ? 0 : deal.free || deal.discountUsd ? offer.priceUsd : offer.originalUsd;
  const struck = !quote && was > price;
  const dealLabel = deal.free && launch
    ? t("move.offer.freeLabel", { remaining: launch.remaining, limit: launch.limit })
    : deal.discountUsd
      ? t("move.offer.discountLabel", { discount: usd(deal.discountUsd) })
      : t("pricing.launchPrice");

  return (
    <Box component="section" sx={{ borderBottom: "1px solid var(--line)" }}>
      <SectionHead
        accent
        label={t("move.offer.label")}
        title={quote ? t("move.offer.quoteTitle") : deal.free ? t("move.offer.freeTitle") : t("move.offer.title")}
        body={quote ? t("move.offer.quoteBody") : deal.free && launch ? t("move.offer.freeBody", { limit: launch.limit }) : t("move.offer.body")}
      />
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0, 5fr) minmax(0, 7fr)" } }}>
        <Box sx={{ p: "var(--pad-cell)", borderTop: "1px solid var(--line)", boxShadow: "inset 0 3px 0 var(--red)", minWidth: 0 }}>
          <Typography variant="label" component="p">
            {plan?.name}
          </Typography>
          {struck && (
            <Typography variant="label" component="p" sx={{ mt: 1.5, color: "var(--red)" }} data-testid="offer-deal-label">
              {dealLabel}
            </Typography>
          )}
          <Box sx={{ mt: struck ? 0.5 : 1.5, display: "flex", alignItems: "baseline", gap: 1.25, flexWrap: "wrap" }}>
            <Typography variant="display" component="p">
              {quote ? t("move.offer.quotePrice") : deal.free ? t("move.offer.freePrice") : usd(price)}
            </Typography>
            {struck && <OriginalPrice>{usd(was)}</OriginalPrice>}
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
            {deal.free ? <FreeClaimAction token={token} onGone={refresh} /> : <OfferAction move={move} token={token} priceUsd={quote ? undefined : price} />}
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

export default OfferCard;
