import { Box, Typography } from "@mui/material";
import { Check, ErrorOutlined } from "@mui/icons-material";

import { useTranslation } from "react-i18next";

export const mono = {
  fontFamily: "'Geist Mono', monospace",
  letterSpacing: "1.2px",
  textTransform: "uppercase",
} as const;

/** Label, title and short body at the top of a section (same rhythm as FoundStats / FidelityScore). */
export const SectionHead = ({
  label,
  title,
  body,
  accent,
}: {
  label: string;
  title: string;
  body?: string;
  accent?: boolean;
}) => (
  <Box sx={{ p: "var(--pad)", pb: 3 }}>
    <Typography
      variant="label"
      component="p"
      sx={{ mb: 1.5, color: accent ? "var(--red)" : undefined }}
    >
      {label}
    </Typography>
    <Typography variant="h3" component="h2" sx={{ overflowWrap: "anywhere" }}>
      {title}
    </Typography>
    {body && (
      <Typography variant="body2" sx={{ mt: 1, maxWidth: 640 }}>
        {body}
      </Typography>
    )}
  </Box>
);

export type StepState = "done" | "next" | "later";

/** Square step marker: red with a check when done, red outline when it's the next one. */
export const StepMarker = ({
  state,
  index,
}: {
  state: StepState;
  index: number;
}) => {
  const base = {
    width: 32,
    height: 32,
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
  } as const;
  if (state === "done")
    return (
      <Box
        aria-hidden
        sx={{ ...base, bgcolor: "var(--red)", color: "#FAFAF8" }}
      >
        <Check sx={{ fontSize: 18 }} />
      </Box>
    );
  return (
    <Box
      aria-hidden
      sx={{
        ...base,
        border: "1px solid",
        borderColor: state === "next" ? "var(--red)" : "var(--line)",
        color: state === "next" ? "text.primary" : "text.disabled",
      }}
    >
      <Typography variant="label" sx={{ color: "inherit" }}>
        {String(index).padStart(2, "0")}
      </Typography>
    </Box>
  );
};

/** Small filled check square, as in the Match score checklist. */
export const CheckBadge = () => (
  <Box
    aria-hidden
    sx={{
      width: 22,
      height: 22,
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      bgcolor: "text.primary",
      color: "background.default",
      "& svg": { fontSize: 16 },
    }}
  >
    <Check />
  </Box>
);

/** Translated API error (`{ error: code }`), in red, announced to screen readers. */
export const ErrorLine = ({ code }: { code?: string }) => {
  const { t } = useTranslation("page");
  if (!code) return null;
  return (
    <Typography
      role="alert"
      variant="body2"
      sx={{
        mt: 1.5,
        color: "var(--red)",
        display: "flex",
        gap: 1,
        alignItems: "flex-start",
      }}
    >
      <ErrorOutlined sx={{ fontSize: 18, mt: "2px", flexShrink: 0 }} />
      {t(`move.errors.${code}`, t("move.errors.generic"))}
    </Typography>
  );
};

/** Numbered how-to, mono numbers in red (like the home-page sections list). */
export const HowTo = ({ steps }: { steps: string[] }) => (
  <Box
    component="ol"
    sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 0.75 }}
  >
    {steps.map((step, i) => (
      <Box
        component="li"
        key={step}
        sx={{ display: "flex", gap: 1.5, alignItems: "baseline" }}
      >
        <Typography
          variant="label"
          sx={{ color: "var(--red)", fontSize: 11, flexShrink: 0 }}
        >
          {String(i + 1).padStart(2, "0")}
        </Typography>
        <Typography variant="body2" sx={{ color: "text.primary" }}>
          {step}
        </Typography>
      </Box>
    ))}
  </Box>
);
