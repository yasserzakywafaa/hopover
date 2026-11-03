// Core utilities
export { useSchemaOrg } from "@yasserzakywafaa/client-core/web";
export {
  getBaseUrl,
  getAbsoluteUrl,
  formatDateISO,
  getImageUrl,
  createPersonSchema,
  createOrganizationSchema,
} from "./schemaHelpers";

// Schema generators
export {
  createOrganizationSchemaForSite,
  createMigrationServiceSchema,
  createHowToSchema,
  ORGANIZATION_ID,
} from "./organizationSchema";
export { createContactPageSchema } from "./contactPageSchema";
export { createBreadcrumbSchema } from "./breadcrumbSchema";
export { createWebPageSchema, createServiceSchema } from "./webPageSchema";
export { createFAQPageSchema } from "./faqSchema";
export type { FAQItem } from "./faqSchema";
