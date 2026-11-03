import { Box, Typography } from "@mui/material";
import {
  createBreadcrumbSchema,
  createFAQPageSchema,
  createHowToSchema,
  createMigrationServiceSchema,
  createWebPageSchema,
  useSchemaOrg,
} from "src/shared/utils/schemaOrg";
import { isNiche, nicheSegment } from "./niches";
import { useLocaleContext, useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";

import ClosingCta from "../Features/features/ClosingCta";
import Faq, { FaqItem } from "../Features/features/Faq";
import { FeaturesContextProvider } from "../Features/store/Provider";
import Hero from "../Features/features/Hero";
import HowItWorks from "../Features/features/HowItWorks";
import NicheLinks from "./NicheLinks";
import NotFoundPage from "../NotFound/NotFound";
import Page from "src/components/shared/Page/Page";
import PricingPlans from "src/components/shared/Pricing/PricingPlans";
import Section from "src/components/shared/Section/Section";
import WhatMoves from "../Features/features/WhatMoves";
import { routes } from "src/application/routes";
import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

interface WhyItem {
  title: string;
  body: string;
}

/** Three reasons this kind of shop moves well with Hopover. */
const NicheWhy = ({ copyKey }: { copyKey: string }) => {
  const { t } = useTranslation("page");
  const items = t(`${copyKey}.why.items`, { returnObjects: true }) as WhyItem[];
  return (
    <Section id="why" label={t("niches.common.whyLabel")} title={t(`${copyKey}.why.title`)} flush>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" },
          borderTop: "1px solid var(--line)",
        }}
      >
        {items.map((item) => (
          <Box
            key={item.title}
            sx={{
              p: "var(--pad-cell)",
              borderRight: { md: "1px solid var(--line)" },
              borderBottom: { xs: "1px solid var(--line)", md: 0 },
              "&:last-of-type": { borderRight: 0, borderBottom: 0 },
              display: "flex",
              flexDirection: "column",
              gap: 1.5,
            }}
          >
            <Box sx={{ width: 8, height: 8, bgcolor: "primary.main" }} />
            <Typography variant="h4" component="h3">
              {item.title}
            </Typography>
            <Typography variant="body2">{item.body}</Typography>
          </Box>
        ))}
      </Box>
    </Section>
  );
};

/**
 * A niche landing page ("/en/squarespace-to-shopify/jewelry"): the home
 * page's structure with copy, FAQ and JSON-LD for one kind of shop.
 */
const NicheContent = ({ niche }: { niche: Parameters<typeof nicheSegment>[0] }) => {
  const { t } = useTranslation("page");
  const { locale } = useLocaleContext();
  const localizedPath = useLocalizedPath();
  const copyKey = `niches.${niche}`;
  const segment = nicheSegment(niche);
  const path = localizedPath(segment);
  const title = t(`${copyKey}.pageTitle`);
  const description = t(`${copyKey}.seoDescription`);
  const nicheFaq = t(`${copyKey}.faq`, { returnObjects: true }) as FaqItem[];

  const schemas = useMemo(() => {
    const allFaq = [...nicheFaq, ...(t("features.faq.items", { returnObjects: true }) as FaqItem[])];
    return {
      page: createWebPageSchema(title, description, path),
      breadcrumb: createBreadcrumbSchema([
        { name: "Hopover", url: localizedPath(routes.features) },
        { name: t(`${copyKey}.link`), url: path },
      ]),
      service: createMigrationServiceSchema(locale, {
        name: title,
        description,
        audience: t("niches.common.audience", { name: t(`${copyKey}.link`).toLowerCase() }),
        path,
      }),
      howTo: createHowToSchema(t("features.steps.title"), t("features.steps.items", { returnObjects: true }) as WhyItem[], path),
      faq: createFAQPageSchema(
        allFaq.map((item) => ({ question: item.q, answer: item.a })),
        path,
      ),
    };
  }, [t, locale, niche]);

  useSchemaOrg(schemas.page, "niche-webpage-schema");
  useSchemaOrg(schemas.breadcrumb, "niche-breadcrumb-schema");
  useSchemaOrg(schemas.service, "niche-service-schema");
  useSchemaOrg(schemas.howTo, "niche-howto-schema");
  useSchemaOrg(schemas.faq, "niche-faq-schema");

  return (
    <FeaturesContextProvider>
      <Page title={title} seo={{ description, segment }}>
        <Hero copyKey={copyKey} />
        <NicheWhy copyKey={copyKey} />
        <HowItWorks />
        <WhatMoves />
        <Section id="pricing-plans" label={t("pricing.label")} title={t("pricing.title")} subtitle={t("pricing.subtitle")} flush>
          <PricingPlans />
        </Section>
        <Faq items={nicheFaq} />
        <NicheLinks current={niche} />
        <ClosingCta />
      </Page>
    </FeaturesContextProvider>
  );
};

const NichePage = () => {
  const { niche } = useParams();
  if (!isNiche(niche)) return <NotFoundPage />;
  // key: a fresh form and schema when moving between niche pages.
  return <NicheContent key={niche} niche={niche} />;
};

export default NichePage;
