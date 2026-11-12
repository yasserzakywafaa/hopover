import { Box, Stack, Typography } from "@mui/material";
import { Trans, useTranslation } from "react-i18next";

import StartMoveForm from "./StartMoveForm";

/** i18n key holding { label, title, subtitle, points }: the home page, or a niche page (`niches.<slug>`). */
interface HeroProps {
  copyKey?: string;
  /** Shown under the subtitle (the free-migration page's live spot counter). */
  extra?: React.ReactNode;
}

/** Positioning on the left, the URL box on a raised panel on the right. */
const Hero = ({ copyKey = "features", extra }: HeroProps) => {
  const { t } = useTranslation("page");
  const key = `${copyKey}.hero`;
  const points = t(`${key}.points`, { returnObjects: true }) as string[];

  return (
    <Box
      component="section"
      aria-label={t(`${key}.label`)}
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "7fr 5fr" },
        borderBottom: "1px solid var(--line)",
      }}
    >
      <Stack
        sx={{
          justifyContent: "space-between",
          gap: 5,
          p: { xs: "36px var(--pad) 40px", md: "clamp(40px, 8vh, 80px) var(--pad) var(--pad)" },
        }}
      >
        <Box>
          <Typography variant="label" component="p" sx={{ mb: 3 }}>
            {t(`${key}.label`)}
          </Typography>
          <Typography variant="h1">
            <Trans
              t={t}
              i18nKey={`${key}.title`}
              components={{ accent: <Box component="span" sx={{ color: "primary.main" }} /> }}
            />
          </Typography>
          <Typography variant="lede" sx={{ mt: 3, maxWidth: 560, color: "text.secondary", fontWeight: 400 }}>
            {t(`${key}.subtitle`)}
          </Typography>
          {extra}
        </Box>

        <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25 }}>
          {points.map((point) => (
            <Box component="li" key={point} sx={{ display: "flex", gap: 1.5, alignItems: "center" }}>
              <Box sx={{ width: 8, height: 8, bgcolor: "primary.main", flexShrink: 0 }} />
              <Typography variant="body2" sx={{ color: "text.primary" }}>
                {point}
              </Typography>
            </Box>
          ))}
        </Box>
      </Stack>

      <Box
        sx={{
          bgcolor: "var(--surface-panel)",
          borderTop: { xs: "1px solid var(--line)", md: 0 },
          borderLeft: { md: "1px solid var(--line)" },
          p: "var(--pad)",
          display: "flex",
          alignItems: "center",
        }}
      >
        <Box sx={{ width: "100%" }}>
          <StartMoveForm />
        </Box>
      </Box>
    </Box>
  );
};

export default Hero;
