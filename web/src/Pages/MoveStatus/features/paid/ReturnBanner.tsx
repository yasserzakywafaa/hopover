import { Box, IconButton, Typography } from "@mui/material";
import { useEffect, useState } from "react";

import { Close } from "@mui/icons-material";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

export interface ReturnParams {
  paid: boolean;
  connected: boolean;
  shopError?: string;
}

/**
 * Reads the one-off flags Stripe / Shopify send the merchant back with
 * (?paid=1, ?connected=1, ?shop_error=code) once, then drops them from the URL
 * so a reload or a shared link doesn't show them again.
 */
export const useReturnParams = (): ReturnParams => {
  const [params, setParams] = useSearchParams();
  const [initial] = useState<ReturnParams>(() => ({
    paid: params.get("paid") === "1",
    connected: params.get("connected") === "1",
    shopError: params.get("shop_error") ?? undefined,
  }));

  useEffect(() => {
    if (
      !params.has("paid") &&
      !params.has("connected") &&
      !params.has("shop_error")
    )
      return;
    const next = new URLSearchParams(params);
    ["paid", "connected", "shop_error"].forEach((key) => next.delete(key));
    setParams(next, { replace: true });
  }, []);

  return initial;
};

/** Thin strip under the header bar: a red square for news, red text for an error. */
const ReturnBanner = ({
  returned,
  paymentConfirmed,
}: {
  returned: ReturnParams;
  paymentConfirmed: boolean;
}) => {
  const { t } = useTranslation("page");
  const [open, setOpen] = useState(true);
  const message = returned.shopError
    ? t(`move.errors.${returned.shopError}`, t("move.banner.shopError"))
    : returned.connected
      ? t("move.banner.connected")
      : returned.paid
        ? t(paymentConfirmed ? "move.banner.paid" : "move.banner.paying")
        : undefined;
  if (!open || !message) return null;
  const error = Boolean(returned.shopError);

  return (
    <Box
      role={error ? "alert" : "status"}
      sx={{
        pl: "var(--pad)",
        pr: 1,
        py: 1,
        minHeight: 56,
        borderBottom: "1px solid var(--line)",
        bgcolor: "var(--surface-panel)",
        display: "flex",
        gap: 1.5,
        alignItems: "center",
      }}
    >
      <Box sx={{ width: 8, height: 8, bgcolor: "var(--red)", flexShrink: 0 }} />
      <Typography
        variant="body2"
        sx={{
          color: error ? "var(--red)" : "text.primary",
          fontWeight: 500,
          flex: 1,
          minWidth: 0,
        }}
      >
        {message}
      </Typography>
      <IconButton
        aria-label={t("move.banner.close")}
        onClick={() => setOpen(false)}
        size="small"
        sx={{ color: "text.secondary" }}
      >
        <Close fontSize="small" />
      </IconButton>
    </Box>
  );
};

export default ReturnBanner;
