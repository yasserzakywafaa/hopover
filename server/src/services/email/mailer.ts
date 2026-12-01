import CONFIG from "../../config";
import { createSmtpTransporter } from "./utils/sendEmail";

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export const isEmailConfigured = (): boolean => Boolean(CONFIG.SMTP && CONFIG.EMAIL && CONFIG.EMAIL_PASSWORD);

/** Admin inbox for "a person should look at this" notices (the SMTP mailbox itself). */
export const getAdminEmail = (): string | undefined => CONFIG.EMAIL;

/** Sends one email over SMTP and throws on failure (or when email is not configured). */
export const deliverMail = async (message: MailMessage): Promise<void> => {
  if (!isEmailConfigured()) {
    throw new Error("Email configuration error: SMTP, EMAIL and EMAIL_PASSWORD must be set");
  }
  await createSmtpTransporter().sendMail({ from: `"Hopover" <${CONFIG.EMAIL}>`, ...message });
};

/**
 * Sends one email over SMTP. Email is optional here: without credentials the message is
 * logged and skipped, and failures are logged, never thrown.
 */
export const sendMail = async (message: MailMessage): Promise<boolean> => {
  if (!isEmailConfigured()) {
    console.warn(`✉️  Email not configured, skipped: "${message.subject}" → ${message.to}`);
    return false;
  }
  try {
    await deliverMail(message);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send email "${message.subject}"`, error);
    return false;
  }
};
