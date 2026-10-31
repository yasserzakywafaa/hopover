import * as Handlebars from "handlebars";

import { BaseEmailData } from "./types";
import CONFIG from "../../config";

import { EMAIL_TEMPLATES, EmailTemplateName } from "./templates/emailTemplates";

// Logo URL constant (PNG: Gmail/Outlook do not render SVG)
export const LOGO_URL = `${CONFIG.APP_URL}/brand/hopover-mark-email.png`;

// Template cache
const templateCache: Map<string, HandlebarsTemplateDelegate> = new Map();

/** Compile and cache a Handlebars template */
const compileTemplate = (templateName: EmailTemplateName): HandlebarsTemplateDelegate => {
  const cached = templateCache.get(templateName);
  if (cached) return cached;

  const source = EMAIL_TEMPLATES[templateName];
  if (!source) {
    throw new Error(`Email template not found: ${templateName}`);
  }
  const compiled = Handlebars.compile(source);
  templateCache.set(templateName, compiled);
  return compiled;
};

/**
 * Render an email template with the provided data
 */
export const renderEmailTemplate = <T extends BaseEmailData>(
  templateName: EmailTemplateName,
  data: T,
): string => {
  try {
    const template = compileTemplate(templateName);

    // Ensure appUrl is always set and add current year for footer
    const currentYear = new Date().getFullYear();
    const templateData = {
      ...data,
      appUrl: data.appUrl || CONFIG.APP_URL,
      logoUrl: LOGO_URL,
      siteName: "Hopover",
      year: String(currentYear),
      submittedAt: `${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
    };

    return template(templateData);
  } catch (error: any) {
    throw new Error(
      `Failed to render email template ${templateName}: ${error.message}`,
    );
  }
};

/**
 * Get the logo URL
 */
export const getLogoUrl = (): string => {
  return LOGO_URL;
};
