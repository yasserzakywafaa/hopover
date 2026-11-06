import { Box, Button, Typography } from "@mui/material";
import { CheckCircle } from "@mui/icons-material";
import { LiveItem, MoveSummary } from "src/shared/types/move";

import { useState } from "react";
import { useTranslation } from "react-i18next";

const formatPrice = (price: LiveItem["price"], locale: string) => {
  if (!price) return "";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: price.currency,
    }).format(price.amount);
  } catch {
    return `${price.amount} ${price.currency}`;
  }
};

/** Retries can repeat an item: keep the first of each kind + title. */
const unique = (items: LiveItem[]) => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.kind}:${item.title}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const MILESTONES_FOLDED = 6;
const PRODUCTS_FOLDED = 4;

const appear = {
  animation: "liveIn 420ms ease-out both",
  "@keyframes liveIn": {
    from: { opacity: 0, transform: "translateY(8px)" },
    to: { opacity: 1, transform: "none" },
  },
};

/**
 * The live show: products appear one by one as they land on Shopify, with the
 * other milestones (store ready, pages, design) as a short checklist. The
 * preview limits sit in the header so nobody expects their whole shop here.
 */
const LiveFeed = ({
  summary,
  done,
}: {
  summary: MoveSummary;
  done: boolean;
}) => {
  const { t, i18n } = useTranslation("page");
  const items = unique(summary.live ?? []);
  const products = items.filter((i) => i.kind === "product");
  const milestones = items.filter((i) => i.kind !== "product");
  const limits = summary.limits;
  const total = summary.found?.products;
  const [expanded, setExpanded] = useState(false);
  if (!items.length && !limits) return null;
  // While it runs everything shows (it's the live show); once done, fold to one row each to cut scrolling.
  const folded = done && !expanded;
  const shownMilestones = folded
    ? milestones.slice(0, MILESTONES_FOLDED)
    : milestones;
  const shownProducts = folded ? products.slice(0, PRODUCTS_FOLDED) : products;
  const hidden =
    milestones.length -
    shownMilestones.length +
    products.length -
    shownProducts.length;

  return (
    <Box
      component="section"
      aria-live="polite"
      sx={{ borderBottom: "1px solid var(--line)" }}
    >
      <Box sx={{ p: "var(--pad)", pb: 3 }}>
        <Typography
          variant="label"
          component="p"
          sx={{ mb: 1.5, display: "flex", alignItems: "center", gap: 1 }}
        >
          {!done && (
            <Box
              component="span"
              sx={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                bgcolor: "var(--red)",
                animation: "pulse 1.4s ease-in-out infinite",
                "@keyframes pulse": { "50%": { opacity: 0.25 } },
              }}
            />
          )}
          {t("move.live.label")}
        </Typography>
        <Typography variant="h3" component="h2">
          {t(done ? "move.live.titleDone" : "move.live.title")}
        </Typography>
        {limits && (
          <Typography variant="body2" sx={{ mt: 1, maxWidth: 640 }}>
            {t("move.live.limits", limits)}
            {total !== undefined && total > limits.products
              ? ` ${t("move.live.limitsMore", { count: total })}`
              : ""}
          </Typography>
        )}
        {milestones.length > 0 && (
          <Box
            component="ul"
            sx={{
              listStyle: "none",
              p: 0,
              m: 0,
              mt: 2,
              display: "flex",
              flexWrap: "wrap",
              gap: 1,
            }}
          >
            {shownMilestones.map((item) => (
              <Box
                component="li"
                key={`${item.kind}:${item.title}`}
                sx={{
                  ...appear,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 0.75,
                  px: 1.25,
                  py: 0.5,
                  border: "1px solid var(--line)",
                  fontSize: 14,
                }}
              >
                <CheckCircle sx={{ fontSize: 16, color: "text.primary" }} />
                {item.kind === "collection" ||
                item.kind === "page" ||
                item.kind === "menu"
                  ? `${t(`move.live.kinds.${item.kind}`)}: ${item.title}`
                  : t(`move.live.kinds.${item.kind}`, { title: item.title })}
              </Box>
            ))}
          </Box>
        )}
      </Box>
      {products.length > 0 && (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(4, 1fr)" },
            borderTop: "1px solid var(--line)",
          }}
        >
          {shownProducts.map((product, index) => (
            <Box
              key={product.title}
              sx={{
                ...appear,
                p: "var(--pad-cell)",
                borderLeft: {
                  xs: index % 2 ? "1px solid var(--line)" : "none",
                  sm: index % 4 ? "1px solid var(--line)" : "none",
                },
                borderTop: {
                  xs: index >= 2 ? "1px solid var(--line)" : "none",
                  sm: index >= 4 ? "1px solid var(--line)" : "none",
                },
              }}
            >
              <Box
                sx={{
                  position: "relative",
                  aspectRatio: "1 / 1",
                  bgcolor: "#fff",
                  border: "1px solid var(--line)",
                  overflow: "hidden",
                }}
              >
                {product.imageUrl && (
                  <Box
                    component="img"
                    src={`${product.imageUrl}${product.imageUrl.includes("?") ? "&" : "?"}format=500w`}
                    alt={product.title}
                    loading="lazy"
                    sx={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      display: "block",
                    }}
                  />
                )}
                <Box
                  sx={{
                    position: "absolute",
                    left: 8,
                    top: 8,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.5,
                    px: 1,
                    py: 0.25,
                    bgcolor: "rgba(255,255,255,0.94)",
                    color: "#111",
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  <CheckCircle sx={{ fontSize: 14, color: "#111" }} />
                  {t("move.live.onShopify")}
                </Box>
              </Box>
              <Typography
                variant="body2"
                sx={{ mt: 1, color: "text.primary", fontWeight: 500 }}
              >
                {product.title}
              </Typography>
              <Typography variant="body2">
                {formatPrice(product.price, i18n.language)}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
      {done && (hidden > 0 || expanded) && (
        <Box
          sx={{ px: "var(--pad)", py: 1.5, borderTop: "1px solid var(--line)" }}
        >
          <Button
            size="small"
            variant="text"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
          >
            {expanded
              ? t("move.live.showLess")
              : t("move.live.showAll", {
                  count: milestones.length + products.length,
                })}
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default LiveFeed;
