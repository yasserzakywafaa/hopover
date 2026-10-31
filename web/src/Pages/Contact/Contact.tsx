import "./Contact.scss";

import { Box } from "@mui/material";
import {
  createBreadcrumbSchema,
  createContactPageSchema,
  createOrganizationSchemaForSite,
  useSchemaOrg,
} from "src/shared/utils/schemaOrg";

import ContactForm from "./features/ContactForm";
import Section from "src/components/shared/Section/Section";
import Page from "src/components/shared/Page/Page";
import { routes } from "src/application/routes";
import { useLocalizedPath, useLocaleContext } from "@yasserzakywafaa/client-core/web/i18n";
import { useContactContext } from "./store/Provider";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

const ContactPage = () => {
  const { t } = useTranslation("page");
  const { locale } = useLocaleContext();
  const localizedPath = useLocalizedPath();
  const {
    store: {
      state: { isFetching },
    },
  } = useContactContext();

  // Generate ContactPage schema for SEO
  const contactPageSchema = useMemo(
    () => createContactPageSchema(locale),
    [locale],
  );

  // Generate Organization schema with contact information
  const organizationSchema = useMemo(
    () => createOrganizationSchemaForSite(locale),
    [locale],
  );

  // Generate Breadcrumb schema
  const breadcrumbSchema = useMemo(() => {
    const breadcrumbs = [
      { name: t("contact.breadcrumbHome"), url: localizedPath(routes.features) },
      {
        name: t("contact.breadcrumbContact"),
        url: localizedPath(routes.contact),
      },
    ];
    return createBreadcrumbSchema(breadcrumbs);
  }, [localizedPath, t]);

  // Inject Schema.org structured data
  useSchemaOrg(contactPageSchema, "contact-page-schema");
  useSchemaOrg(organizationSchema, "contact-organization-schema");
  useSchemaOrg(breadcrumbSchema, "contact-breadcrumb-schema");

  return (
    <Page
      title={t("contact.pageTitle")}
      className="contact-page"
      isLoading={isFetching}
      seo={{ description: t("contact.subtitle"), segment: routes.contact }}
    >
      <Section
        id="contact"
        label={t("contact.label")}
        title={t("contact.title")}
        subtitle={t("contact.subtitle")}
        isPageTitle
      >
        <Box sx={{ maxWidth: 560 }}>
          <ContactForm />
        </Box>
      </Section>
    </Page>
  );
};

export default ContactPage;
