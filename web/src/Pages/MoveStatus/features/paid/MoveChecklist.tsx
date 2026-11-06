import { Box, Button, Typography } from "@mui/material";
import { moveRef, trackEvent } from "src/shared/utils/ga4";
import { ErrorLine, SectionHead } from "./ui";
import { FullMissing, PublicMove } from "src/shared/types/move";

import { ArrowForward } from "@mui/icons-material";
import ConnectStoreStep from "./ConnectStoreStep";
import ProductSourceStep from "./ProductSourceStep";
import ThemeAccessStep from "./ThemeAccessStep";
import { useMoveStatusContext } from "../../store/Provider";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useUsd } from "./helpers";

/** The server says what's missing; older servers don't, so work it out the same way. */
const missingFor = (move: PublicMove): FullMissing[] =>
  move.fullMissing ?? [
    ...(move.payment?.status === "paid" ? [] : (["payment"] as const)),
    ...(move.target?.connectedAt ? [] : (["store"] as const)),
  ];

const StartMove = ({ move, token }: { move: PublicMove; token: string }) => {
  const { t } = useTranslation("page");
  const { manager } = useMoveStatusContext();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const missing = missingFor(move);
  const ready = missing.length === 0;

  const start = async () => {
    setBusy(true);
    setError(undefined);
    const result = await manager.handleStartFullMove(token);
    setBusy(false);
    if (!result.ok) setError(result.error);
    else trackEvent("full_move_start", { move_ref: moveRef(token) });
  };

  return (
    <Box
      sx={{
        p: "var(--pad-cell)",
        borderTop: "1px solid var(--line)",
        bgcolor: "var(--surface-panel)",
      }}
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          alignItems: { xs: "stretch", md: "center" },
          justifyContent: "space-between",
          gap: 2.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h5" component="p">
            {ready
              ? t("move.checklist.start.readyTitle")
              : t("move.checklist.start.waitTitle")}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5, maxWidth: 560 }}>
            {ready
              ? t("move.checklist.start.readyBody")
              : missing
                  .map((m) => t(`move.checklist.start.missing.${m}`))
                  .join(" ")}
          </Typography>
        </Box>
        <Button
          color="primary"
          disabled={!ready}
          loading={busy}
          loadingPosition="end"
          endIcon={<ArrowForward />}
          onClick={start}
          sx={{
            flexShrink: 0,
            justifyContent: "space-between",
            minWidth: { md: 220 },
          }}
        >
          {t("move.checklist.start.cta")}
        </Button>
      </Box>
      <ErrorLine code={error} />
    </Box>
  );
};

/** After payment: connect the store, choose where products come from, then start the full move. */
const MoveChecklist = ({
  move,
  token,
}: {
  move: PublicMove;
  token: string;
}) => {
  const { t } = useTranslation("page");
  const usd = useUsd();
  const connected = Boolean(move.target?.connectedAt);
  const sourced =
    move.productSource?.kind === "api" || move.productSource?.kind === "csv";
  const payment = move.payment;
  const paidLabel = payment
    ? t("move.checklist.paid", {
        plan: t(`move.checklist.tiers.${payment.tier}`),
        price: usd(Math.round(payment.amountTotal / 100)),
      })
    : t("move.checklist.label");

  return (
    <Box
      component="section"
      id="move-checklist"
      sx={{ borderBottom: "1px solid var(--line)" }}
    >
      <SectionHead
        accent
        label={paidLabel}
        title={t("move.checklist.title")}
        body={t("move.checklist.body")}
      />
      <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
        <ConnectStoreStep
          move={move}
          token={token}
          state={connected ? "done" : "next"}
        />
        <ProductSourceStep
          move={move}
          token={token}
          state={sourced ? "done" : connected ? "next" : "later"}
        />
        <ThemeAccessStep move={move} token={token} />
      </Box>
      <StartMove move={move} token={token} />
    </Box>
  );
};

export default MoveChecklist;
