import {
  createBreadcrumbSchema,
  createMigrationServiceSchema,
  useSchemaOrg,
} from "src/shared/utils/schemaOrg";
import { useLocaleContext, useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";

import FreeOfferNotice from "src/components/shared/FreeOfferNotice/FreeOfferNotice";
import Page from "src/components/shared/Page/Page";
import PricingPlans from "src/components/shared/Pricing/PricingPlans";
import Section from "src/components/shared/Section/Section";
import { routes } from "src/application/routes";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

const PricingPage = () => {
  const { t } = useTranslation("page");
  const { locale } = useLocaleContext();
  const localizedPath = useLocalizedPath();

  const serviceSchema = useMemo(() => createMigrationServiceSchema(locale), [locale]);
  const breadcrumbSchema = useMemo(
    () =>
      createBreadcrumbSchema([
        { name: t("pricing.breadcrumbHome"), url: localizedPath(routes.features) },
        { name: t("pricing.breadcrumbPricing"), url: localizedPath(routes.pricing) },
      ]),
    [localizedPath, t],
  );
  useSchemaOrg(serviceSchema, "pricing-service-schema");
  useSchemaOrg(breadcrumbSchema, "pricing-breadcrumb-schema");

  return (
    <Page
      title={t("pricing.pageTitle")}
      seo={{ description: t("pricing.seoDescription"), segment: routes.pricing }}
    >
      <Section
        id="pricing"
        label={t("pricing.label")}
        title={t("pricing.title")}
        subtitle={t("pricing.subtitle")}
        flush
        isPageTitle
      >
        <FreeOfferNotice placement="pricing" />
        <PricingPlans />
      </Section>
    </Page>
  );
};

export default PricingPage;
