import { Box, Typography } from "@mui/material";
import { Check, HourglassEmpty } from "@mui/icons-material";
import { PublicMove, PublicMoveStep } from "src/shared/types/move";

import { useTranslation } from "react-i18next";

const duration = (step: PublicMoveStep): string | undefined => {
  if (!step.startedAt) return undefined;
  const end = step.endedAt ? new Date(step.endedAt).getTime() : Date.now();
  const seconds = Math.max(
    1,
    Math.round((end - new Date(step.startedAt).getTime()) / 1000),
  );
  return seconds < 60
    ? `${seconds}s`
    : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
};

const Marker = ({ step, index }: { step: PublicMoveStep; index: number }) => {
  const base = {
    width: 32,
    height: 32,
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
  };
  if (step.status === "done" || step.status === "skipped")
    return (
      <Box sx={{ ...base, bgcolor: "var(--red)", color: "#FAFAF8" }}>
        <Check sx={{ fontSize: 18 }} />
      </Box>
    );
  if (step.status === "blocked" || step.status === "failed")
    return (
      <Box
        sx={{
          ...base,
          border: "1px solid var(--line)",
          color: "text.secondary",
        }}
      >
        <HourglassEmpty sx={{ fontSize: 16 }} />
      </Box>
    );
  return (
    <Box
      sx={{
        ...base,
        border: "1px solid",
        borderColor: step.status === "running" ? "var(--red)" : "var(--line)",
        color: step.status === "running" ? "text.primary" : "text.disabled",
      }}
    >
      <Typography variant="label" sx={{ color: "inherit" }}>
        {String(index + 1).padStart(2, "0")}
      </Typography>
    </Box>
  );
};

/** The four steps, each with its own % and time. Finished steps fold to one line. */
const StepRail = ({ move }: { move: PublicMove }) => {
  const { t } = useTranslation("page");
  const live = move.status === "running" || move.status === "moving";

  return (
    <Box
      component="ol"
      sx={{
        listStyle: "none",
        m: 0,
        p: 0,
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "repeat(4, 1fr)" },
        borderBottom: "1px solid var(--line)",
      }}
    >
      {move.steps.map((step, index) => {
        const waiting = step.status === "blocked" || step.status === "failed";
        const time = duration(step);
        const finished = step.status === "done" || step.status === "skipped";
        if (!live || finished) {
          return (
            <Box
              component="li"
              key={step.name}
              sx={{
                px: "var(--pad-cell)",
                py: 1.5,
                borderLeft: { md: index ? "1px solid var(--line)" : "none" },
                borderTop: {
                  xs: index ? "1px solid var(--line)" : "none",
                  md: "none",
                },
                display: "flex",
                // Beside a tall running card, keep the folded line at the top instead of floating mid-cell.
                alignItems: live ? "flex-start" : "center",
                pt: live ? "var(--pad-cell)" : 1.5,
                gap: 1.25,
                minWidth: 0,
              }}
            >
              <Box
                sx={{
                  "& > div": { width: 24, height: 24 },
                  "& svg": { fontSize: 14 },
                }}
              >
                <Marker step={step} index={index} />
              </Box>
              <Typography
                variant="body2"
                component="h3"
                sx={{
                  color: "text.primary",
                  fontWeight: 500,
                  minWidth: 0,
                  flexGrow: 1,
                  lineHeight: 1.3,
                }}
              >
                {t(`move.steps.${step.name}.title`)}
              </Typography>
              <Typography variant="label" sx={{ fontSize: 11, flexShrink: 0 }}>
                {finished ? time : t(`move.status.${step.status}`)}
              </Typography>
            </Box>
          );
        }
        return (
          <Box
            component="li"
            key={step.name}
            sx={{
              p: "var(--pad-cell)",
              borderLeft: { md: index ? "1px solid var(--line)" : "none" },
              borderTop: {
                xs: index ? "1px solid var(--line)" : "none",
                md: "none",
              },
              opacity: step.status === "queued" ? 0.55 : 1,
              display: "flex",
              flexDirection: "column",
              gap: 1.5,
            }}
          >
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
              }}
            >
              <Marker step={step} index={index} />
              <Typography
                variant="label"
                sx={{
                  color: step.status === "running" ? "var(--red)" : undefined,
                }}
              >
                {step.status === "running"
                  ? `${step.percent}%`
                  : t(`move.status.${step.status}`)}
              </Typography>
            </Box>
            <Box>
              <Typography variant="h5" component="h3" sx={{ fontSize: 17 }}>
                {t(`move.steps.${step.name}.title`)}
              </Typography>
              {/* Queued steps show only their title: the running one carries the detail. */}
              {step.status !== "queued" && (
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  {waiting
                    ? t(
                        `move.steps.${step.name}.waiting`,
                        t("move.waitingShort"),
                      )
                    : t(
                        `move.${move.phase === "full" ? "full.steps" : "steps"}.${step.name}.body`,
                      )}
                </Typography>
              )}
            </Box>
            <Box sx={{ mt: "auto", height: 2, bgcolor: "var(--line)" }}>
              <Box
                sx={{
                  height: "100%",
                  width: `${step.percent}%`,
                  bgcolor: waiting ? "text.disabled" : "var(--red)",
                  transition: "width 700ms ease",
                }}
              />
            </Box>
            {time && (
              <Typography variant="label" sx={{ fontSize: 11 }}>
                {time}
              </Typography>
            )}
          </Box>
        );
      })}
    </Box>
  );
};

export default StepRail;
