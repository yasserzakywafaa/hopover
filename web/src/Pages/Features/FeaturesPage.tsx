import {
  createFAQPageSchema,
  createHowToSchema,
  createMigrationServiceSchema,
  createOrganizationSchemaForSite,
  useSchemaOrg,
} from "src/shared/utils/schemaOrg";
import { useLocaleContext, useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";

import ClosingCta from "./features/ClosingCta";
import Compare from "./features/Compare";
import Faq, { FaqItem } from "./features/Faq";
import FreeOfferNotice from "src/components/shared/FreeOfferNotice/FreeOfferNotice";
import { FeaturesContextProvider } from "./store/Provider";
import Hero from "./features/Hero";
import NicheLinks from "../Niche/NicheLinks";
import HowItWorks from "./features/HowItWorks";
import Page from "src/components/shared/Page/Page";
import PricingPlans from "src/components/shared/Pricing/PricingPlans";
import Section from "src/components/shared/Section/Section";
import WhatMoves from "./features/WhatMoves";
import { routes } from "src/application/routes";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

/** The landing page (route ""): URL box first, then the facts. */
const FeaturesPage = () => {
  const { t } = useTranslation("page");
  const { locale } = useLocaleContext();
  const localizedPath = useLocalizedPath();

  const organizationSchema = useMemo(() => createOrganizationSchemaForSite(locale), [locale]);
  const serviceSchema = useMemo(() => createMigrationServiceSchema(locale), [locale]);
  const faqSchema = useMemo(() => {
    const items = t("features.faq.items", { returnObjects: true }) as FaqItem[];
    return createFAQPageSchema(
      items.map((item) => ({ question: item.q, answer: item.a })),
      localizedPath(routes.features),
    );
  }, [t, localizedPath]);

  const howToSchema = useMemo(
    () =>
      createHowToSchema(
        t("features.steps.title"),
        t("features.steps.items", { returnObjects: true }) as { title: string; body: string }[],
        localizedPath(routes.features),
      ),
    [t, localizedPath],
  );

  useSchemaOrg(organizationSchema, "organization-schema");
  useSchemaOrg(howToSchema, "howto-schema");
  useSchemaOrg(serviceSchema, "service-schema");
  useSchemaOrg(faqSchema, "faq-page-schema");

  return (
    <FeaturesContextProvider>
      <Page
        title={t("features.pageTitle")}
        seo={{ description: t("features.seoDescription"), segment: routes.features }}
      >
        <Hero />
        <HowItWorks />
        <WhatMoves />
        <Compare />
        <FreeOfferNotice placement="home" />
        <Section
          id="pricing-plans"
          label={t("pricing.label")}
          title={t("pricing.title")}
          subtitle={t("pricing.subtitle")}
          flush
        >
          <PricingPlans />
        </Section>
        <NicheLinks />
        <Faq />
        <ClosingCta />
      </Page>
    </FeaturesContextProvider>
  );
};

export default FeaturesPage;
