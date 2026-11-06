import { Box, Typography } from "@mui/material";
import { Check, Close } from "@mui/icons-material";

import { Fidelity } from "src/shared/types/move";
import { useCountUp } from "./useCountUp";
import { useTranslation } from "react-i18next";

const mono = {
  fontFamily: "'Geist Mono', monospace",
  letterSpacing: "1.2px",
  textTransform: "uppercase",
} as const;

/** Score ring: hairline track, red arc, big number in the middle. */
const Ring = ({ score, label }: { score: number; label: string }) => {
  const shown = useCountUp(score);
  const r = 52;
  const length = 2 * Math.PI * r;
  return (
    <Box
      role="img"
      aria-label={label}
      sx={{
        position: "relative",
        width: { xs: 112, md: 136 },
        height: { xs: 112, md: 136 },
        flexShrink: 0,
      }}
    >
      <Box
        component="svg"
        viewBox="0 0 120 120"
        sx={{
          width: "100%",
          height: "100%",
          transform: "rotate(-90deg)",
          display: "block",
        }}
      >
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="var(--line)"
          strokeWidth="6"
        />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="var(--red)"
          strokeWidth="6"
          strokeDasharray={`${(length * Math.max(0, Math.min(100, shown))) / 100} ${length}`}
        />
      </Box>
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeContent: "center",
          textAlign: "center",
        }}
      >
        <Typography
          sx={{
            fontSize: { xs: 36, md: 44 },
            lineHeight: 1,
            fontWeight: 700,
            letterSpacing: "-1.5px",
            color: "text.primary",
          }}
        >
          {shown}
        </Typography>
        <Typography
          sx={{ ...mono, fontSize: 10, mt: 0.5, color: "text.secondary" }}
        >
          /100
        </Typography>
      </Box>
    </Box>
  );
};

/** One thin bar per page (desktop and phone averaged). */
const PageBars = ({ visual }: { visual: Fidelity["visual"] }) => {
  const { t } = useTranslation("page");
  const roles = [...new Set(visual.map((v) => v.role))];
  return (
    <Box
      component="ul"
      sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 1 }}
    >
      {roles.map((role) => {
        const scores = visual
          .filter((v) => v.role === role)
          .map((v) => v.score);
        const score = Math.round(
          scores.reduce((a, b) => a + b, 0) / scores.length,
        );
        return (
          <Box
            component="li"
            key={role}
            sx={{
              display: "grid",
              gridTemplateColumns: "72px 1fr 28px",
              alignItems: "center",
              gap: 1.5,
            }}
          >
            <Typography
              variant="body2"
              sx={{ fontSize: 13, color: "text.primary" }}
            >
              {t(`move.pages.${role}`, role)}
            </Typography>
            <Box
              sx={{ height: 4, bgcolor: "var(--line)", position: "relative" }}
            >
              <Box
                sx={{
                  position: "absolute",
                  inset: 0,
                  width: `${score}%`,
                  bgcolor: "text.primary",
                }}
              />
            </Box>
            <Typography
              sx={{
                ...mono,
                fontSize: 11,
                textAlign: "right",
                color: "text.secondary",
              }}
            >
              {score}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
};

/**
 * "Match score": the Checker's verdict next to the before/after slider.
 * Overall score in a ring, per-page picture scores, and the storefront
 * checklist with a translated label per check.
 */
const FidelityScore = ({ fidelity }: { fidelity: Fidelity }) => {
  const { t } = useTranslation("page");
  const passed = fidelity.checks.filter((c) => c.ok).length;
  const verdict =
    fidelity.score >= 85 ? "high" : fidelity.score >= 70 ? "mid" : "low";
  const visualAvg = fidelity.visual.length
    ? Math.round(
        fidelity.visual.reduce((sum, v) => sum + v.score, 0) /
          fidelity.visual.length,
      )
    : undefined;

  return (
    <Box component="section" sx={{ borderBottom: "1px solid var(--line)" }}>
      <Box sx={{ p: "var(--pad)", pb: 3 }}>
        <Typography
          variant="label"
          component="p"
          sx={{ mb: 1.5, color: "var(--red)" }}
        >
          {t("move.fidelity.label")}
        </Typography>
        <Typography variant="h3" component="h2">
          {t("move.fidelity.title")}
        </Typography>
        <Typography variant="body2" sx={{ mt: 1, maxWidth: 600 }}>
          {t("move.fidelity.body")}
        </Typography>
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            md: "minmax(0, 5fr) minmax(0, 7fr)",
          },
        }}
      >
        <Box
          sx={{
            p: "var(--pad-cell)",
            borderTop: "1px solid var(--line)",
            minWidth: 0,
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: { xs: 2.5, md: 3 },
            }}
          >
            <Ring
              score={fidelity.score}
              label={t("move.fidelity.aria", { score: fidelity.score })}
            />
            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  color: "text.primary",
                  fontWeight: 600,
                  fontSize: { xs: 16, md: 18 },
                  lineHeight: 1.3,
                }}
              >
                {t(`move.fidelity.verdict.${verdict}`)}
              </Typography>
              <Box sx={{ mt: 1.25, display: "grid", gap: 0.5 }}>
                {visualAvg !== undefined && (
                  <Typography
                    sx={{ ...mono, fontSize: 11, color: "text.secondary" }}
                  >
                    {t("move.fidelity.pictures")} · {visualAvg}
                  </Typography>
                )}
                {fidelity.checks.length > 0 && (
                  <Typography
                    sx={{ ...mono, fontSize: 11, color: "text.secondary" }}
                  >
                    {t("move.fidelity.details")} ·{" "}
                    {t("move.fidelity.detailsCount", {
                      ok: passed,
                      total: fidelity.checks.length,
                    })}
                  </Typography>
                )}
              </Box>
            </Box>
          </Box>
          {fidelity.visual.length > 0 && (
            <Box sx={{ mt: 3 }}>
              <PageBars visual={fidelity.visual} />
            </Box>
          )}
        </Box>

        {fidelity.checks.length > 0 && (
          <Box
            sx={{
              p: "var(--pad-cell)",
              borderTop: "1px solid var(--line)",
              borderLeft: { md: "1px solid var(--line)" },
              minWidth: 0,
            }}
          >
            <Typography variant="label" component="p" sx={{ mb: 2 }}>
              {t("move.fidelity.details")}
            </Typography>
            <Box
              component="ul"
              sx={{ m: 0, p: 0, listStyle: "none", display: "grid" }}
            >
              {fidelity.checks.map((check) => (
                <Box
                  component="li"
                  key={check.key}
                  title={check.detail}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    py: 1.1,
                    borderBottom: "1px solid var(--line)",
                    minWidth: 0,
                    "&:last-of-type": { borderBottom: "none" },
                  }}
                >
                  <Box
                    aria-hidden
                    sx={{
                      width: 22,
                      height: 22,
                      flexShrink: 0,
                      display: "grid",
                      placeItems: "center",
                      border: "1px solid",
                      borderColor: check.ok ? "text.primary" : "var(--red)",
                      bgcolor: check.ok ? "text.primary" : "transparent",
                      color: check.ok ? "background.default" : "var(--red)",
                      "& svg": { fontSize: 16 },
                    }}
                  >
                    {check.ok ? <Check /> : <Close />}
                  </Box>
                  <Typography
                    variant="body2"
                    sx={{
                      color: "text.primary",
                      flex: 1,
                      minWidth: 0,
                      lineHeight: 1.35,
                    }}
                  >
                    {t(`move.fidelity.checks.${check.key}`, check.key)}
                  </Typography>
                  <Typography
                    sx={{
                      ...mono,
                      fontSize: 10,
                      flexShrink: 0,
                      color: check.ok ? "text.secondary" : "var(--red)",
                    }}
                  >
                    {t(check.ok ? "move.fidelity.ok" : "move.fidelity.fix")}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
};

export default FidelityScore;
