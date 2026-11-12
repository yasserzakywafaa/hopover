import { Accordion, AccordionDetails, AccordionSummary, Typography } from "@mui/material";

import { Add } from "@mui/icons-material";
import Section from "src/components/shared/Section/Section";
import { trackEvent } from "src/shared/utils/ga4";
import { useTranslation } from "react-i18next";

export interface FaqItem {
  q: string;
  a: string;
}

/** Niche pages pass their own questions first; the general ones follow (unless `only`). */
const Faq = ({ items: extra = [], only = false }: { items?: FaqItem[]; only?: boolean }) => {
  const { t } = useTranslation("page");
  const items = only ? extra : [...extra, ...(t("features.faq.items", { returnObjects: true }) as FaqItem[])];

  return (
    <Section id="faq" label={t("features.faq.label")} title={t("features.faq.title")} flush>
      <div style={{ borderTop: "1px solid var(--line)" }}>
        {items.map((item) => (
          <Accordion
            key={item.q}
            onChange={(_, expanded) => expanded && trackEvent("faq_open", { question: item.q.slice(0, 100) })}
          >
            <AccordionSummary expandIcon={<Add fontSize="small" />} sx={{ px: "var(--pad)" }}>
              <Typography variant="h5" component="h3">
                {item.q}
              </Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ px: "var(--pad)" }}>
              <Typography variant="body2" sx={{ maxWidth: 720 }}>
                {item.a}
              </Typography>
            </AccordionDetails>
          </Accordion>
        ))}
      </div>
    </Section>
  );
};

export default Faq;
