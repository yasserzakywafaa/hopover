import { ContactAdminEmailData, ContactUserEmailData } from "../email/types";
import {
  generateContactAdminPlainText,
  generateContactUserPlainText,
} from "../email/utils/plainTextGenerator";

import CONFIG from "../../config";
import { deliverMail, getAdminEmail } from "../email/mailer";
import { renderEmailTemplate } from "../email/emailTemplateService";

export interface ContactFormState {
  name: string;
  email: string;
  subject: string;
  message: string;
}

type ContactSupportParams = ContactFormState;

export const handleContactSupport = async (props: ContactSupportParams) => {
  const { name, email, subject, message } = props;


  // Prepare admin email data
  const adminEmailData: ContactAdminEmailData = {
    name,
    email,
    subject,
    message,
    appUrl: CONFIG.APP_URL,
  };

  // Prepare user email data
  const userEmailData: ContactUserEmailData = {
    name,
    subject,
    message,
    appUrl: CONFIG.APP_URL,
  };

  // Check admin recipient is configured
  const adminEmail = getAdminEmail();
  if (!adminEmail) {
    console.error("EMAIL is not set");
    throw new Error("Email configuration error: EMAIL is not configured");
  }

  // Generate HTML content using Handlebars templates
  const adminHtmlContent = renderEmailTemplate(
    "contactAdminNotification",
    adminEmailData,
  );
  const userHtmlContent = renderEmailTemplate(
    "contactUserConfirmation",
    userEmailData,
  );

  // Generate plain text fallbacks
  const adminTextContent = generateContactAdminPlainText(adminEmailData);
  const userTextContent = generateContactUserPlainText(userEmailData);

  const mailOptionsAdmin = {
    to: adminEmail,
    subject: `New Contact Form Submission: ${subject}`,
    text: adminTextContent,
    html: adminHtmlContent,
    replyTo: email,
  };

  const mailOptionsUser = {
    to: email,
    subject: "Thank you for contacting us!",
    text: userTextContent,
    html: userHtmlContent,
  };

  try {
    // Send two emails in parallel
    await Promise.all([
      // Email 1: Notification to admin
      deliverMail(mailOptionsAdmin),
      // Email 2: Confirmation to user
      deliverMail(mailOptionsUser),
    ]);
  } catch (error: any) {
    throw error;
  }
};
