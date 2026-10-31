import { Box, Button, Typography } from "@mui/material";
import { MoveStatusContextProvider, useMoveStatusContext } from "./store/Provider";
import { MoveStepStatus, PublicMoveStep } from "src/shared/types/move";

import { ArrowOutward } from "@mui/icons-material";
import Page from "src/components/shared/Page/Page";
import Section from "src/components/shared/Section/Section";
import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

const POLL_MS = 10_000;

const statusColor: Record<MoveStepStatus, string> = {
  queued: "text.disabled",
  running: "text.primary",
  done: "primary.main",
  failed: "error.main",
  skipped: "text.disabled",
};

const StepRow = ({ step, index }: { step: PublicMoveStep; index: number }) => {
  const { t } = useTranslation("page");
  return (
    <Box
      component="li"
      sx={{
        display: "grid",
        gridTemplateColumns: "48px 1fr auto",
        gap: 2,
        alignItems: "baseline",
        px: "var(--pad)",
        py: 2.5,
        borderTop: "1px solid var(--line)",
        opacity: step.status === "queued" ? 0.6 : 1,
      }}
    >
      <Typography variant="label">{String(index + 1).padStart(2, "0")}</Typography>
      <Box>
        <Typography variant="h5" component="h3">
          {t(`move.steps.${step.name}.title`)}
        </Typography>
        <Typography variant="body2">{t(`move.steps.${step.name}.body`)}</Typography>
      </Box>
      <Typography
        variant="label"
        sx={{
          color: statusColor[step.status],
          ...(step.status === "running" && {
            "@keyframes blink": { "50%": { opacity: 0.35 } },
            animation: "blink 1.4s steps(2, start) infinite",
          }),
        }}
      >
        {t(`move.status.${step.status}`)}
      </Typography>
    </Box>
  );
};

const MoveStatusContent = () => {
  const { t } = useTranslation("page");
  const { token = "" } = useParams();
  const {
    store: { state },
    manager: { handleFetchMove },
  } = useMoveStatusContext();
  const { move, isNotFound, isLoading } = state;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const tick = async () => {
      const keepPolling = await handleFetchMove(token);
      if (keepPolling && !cancelled) timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [token]);

  return (
    <Page title={t("move.pageTitle")} noIndex isLoading={isLoading}>
      <Section
        label={t("move.label")}
        title={isNotFound ? t("move.notFound") : t("move.title")}
        subtitle={!isNotFound ? t("move.keepLink") : undefined}
        isPageTitle
      >
        {move && (
          <Typography variant="body2">
            {t("move.source")}:{" "}
            <Box component="span" sx={{ color: "text.primary", fontFamily: "monospace" }}>
              {move.sourceUrl.replace(/^https?:\/\//, "")}
            </Box>
            {move.squarespaceVersion && ` · Squarespace ${move.squarespaceVersion}`}
          </Typography>
        )}
      </Section>

      {move?.preview && (
        <Section sx={{ bgcolor: "var(--surface-panel)" }}>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3, alignItems: "center", justifyContent: "space-between" }}>
            <Box>
              <Typography variant="h3" component="h2">
                {t("move.previewReady")}
              </Typography>
              <Typography variant="body2" sx={{ mt: 1 }}>
                {t("move.previewPassword")}:{" "}
                <Box component="code" sx={{ color: "text.primary" }}>
                  {move.preview.password}
                </Box>
              </Typography>
            </Box>
            <Button color="primary" href={move.preview.url} target="_blank" rel="noopener" endIcon={<ArrowOutward />}>
              {t("move.previewOpen")}
            </Button>
          </Box>
        </Section>
      )}

      {move && (
        <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, borderBottom: "1px solid var(--line)" }}>
          {move.steps.map((step, index) => (
            <StepRow key={step.name} step={step} index={index} />
          ))}
        </Box>
      )}

      {move && (
        <Box sx={{ p: "var(--pad)" }}>
          <Typography variant="body2" sx={{ color: move.status === "failed" ? "error.main" : "text.secondary" }}>
            {move.status === "failed" ? t("move.failed") : move.status === "running" ? t("move.refreshing") : ""}
          </Typography>
        </Box>
      )}
    </Page>
  );
};

const MoveStatusPage = () => (
  <MoveStatusContextProvider>
    <MoveStatusContent />
  </MoveStatusContextProvider>
);

export default MoveStatusPage;
