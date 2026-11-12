import { Box, Typography } from "@mui/material";

import Section from "src/components/shared/Section/Section";
import { useTranslation } from "react-i18next";

interface Step {
  title: string;
  body: string;
}

const HowItWorks = () => {
  const { t } = useTranslation("page");
  const steps = t("features.steps.items", { returnObjects: true }) as Step[];

  return (
    <Section id="how-it-works" label={t("features.steps.label")} title={t("features.steps.title")} flush>
      <Box
        component="ol"
        sx={{
          listStyle: "none",
          m: 0,
          p: 0,
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
          borderTop: "1px solid var(--line)",
        }}
      >
        {steps.map((step, index) => (
          <Box
            component="li"
            key={step.title}
            sx={{
              p: "var(--pad-cell)",
              borderRight: "1px solid var(--line)",
              borderBottom: { xs: "1px solid var(--line)", lg: 0 },
              "&:last-of-type": { borderRight: 0 },
              display: "flex",
              flexDirection: "column",
              gap: 1.5,
            }}
          >
            <Typography variant="label" sx={{ color: "var(--red-text)" }}>
              {String(index + 1).padStart(2, "0")}
            </Typography>
            <Typography variant="h4" component="h3">
              {step.title}
            </Typography>
            <Typography variant="body2">{step.body}</Typography>
          </Box>
        ))}
      </Box>
    </Section>
  );
};

export default HowItWorks;
