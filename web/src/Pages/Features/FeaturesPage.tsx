import "./FeaturesPage.scss";

import {
  FAQItem,
  createFAQPageSchema,
  createOrganizationSchemaForSite,
  createSoftwareApplicationSchema,
  useSchemaOrg,
} from "src/shared/utils/schemaOrg";

import Hero from "./features/Hero";
import Page from "src/components/shared/Page/Page";
import { Testimonial } from "src/shared/types/types";
import { routes } from "src/application/routes";
import { testimonials } from "src/shared/mockedData/Testimonials";
import { useApplicationContext } from "src/application/store/Provider";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useLocaleContext, useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";

const FeaturesPage = () => {
  const { t } = useTranslation("page");
  const { locale } = useLocaleContext();
  const localizedPath = useLocalizedPath();
  const {
    store: {
      state: { isFetching },
    },
  } = useApplicationContext();

  // Testimonials data for reviews
  const testimonialsData: Testimonial[] = useMemo(() => testimonials, []);

  // Calculate aggregate rating (all testimonials are 5 stars)
  const aggregateRating = useMemo(() => {
    const totalReviews = testimonialsData.length;
    const averageRating =
      testimonialsData.reduce(
        (acc, testimonial) => acc + testimonial.rating,
        0,
      ) / totalReviews;
    return {
      ratingValue: averageRating,
      reviewCount: totalReviews,
    };
  }, [testimonialsData]);

  // Generate Organization and SoftwareApplication schemas with ratings and reviews
  const organizationSchema = useMemo(
    () => createOrganizationSchemaForSite(aggregateRating, locale),
    [aggregateRating, locale],
  );
  const softwareApplicationSchema = useMemo(
    () => createSoftwareApplicationSchema(aggregateRating, testimonials),
    [aggregateRating, testimonials],
  );

  // FAQ data for schema
  const faqData: FAQItem[] = useMemo(
    () => [
      {
        question: t("features.faqSchemaQuestion"),
        answer: t("features.faqSchemaAnswer"),
      },
    ],
    [t],
  );

  // Generate FAQ schema
  const faqSchema = useMemo(() => {
    return createFAQPageSchema(faqData, localizedPath(routes.features));
  }, [faqData, localizedPath]);

  // Inject Schema.org structured data
  useSchemaOrg(organizationSchema, "organization-schema");
  useSchemaOrg(softwareApplicationSchema, "software-application-schema");
  useSchemaOrg(faqSchema, "faq-page-schema");

  return (
    <Page
      title={t("features.pageTitle")}
      className="features-page"
      isLoading={isFetching}
      seo={{
        description: t("features.heroSubtitle"),
        segment: routes.features,
      }}
    >
      <Hero />
    </Page>
  );
};

export default FeaturesPage;
