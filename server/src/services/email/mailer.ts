import CONFIG from "../../config";
import { createOAuth2Transporter, createSmtpTransporter } from "./utils/sendEmail";

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

const hasGmail = () =>
  Boolean(CONFIG.GMAIL_CLIENT_ID && CONFIG.GMAIL_CLIENT_SECRET && CONFIG.GMAIL_REFRESH_TOKEN && CONFIG.GMAIL_SENDER);
const hasSmtp = () => Boolean(CONFIG.SMTP && CONFIG.EMAIL && CONFIG.EMAIL_PASSWORD);

export const isEmailConfigured = (): boolean => hasGmail() || hasSmtp();

/** Admin inbox for "a person should look at this" notices. */
export const getAdminEmail = (): string | undefined =>
  CONFIG.GMAIL_FORWARD_TO ?? CONFIG.GMAIL_SENDER ?? CONFIG.EMAIL;

/**
 * Sends one email via Gmail OAuth2 (preferred) or SMTP. Email is optional:
 * without credentials the message is logged and skipped, never thrown.
 */
export const sendMail = async (message: MailMessage): Promise<boolean> => {
  if (!isEmailConfigured()) {
    console.warn(`✉️  Email not configured, skipped: "${message.subject}" → ${message.to}`);
    return false;
  }
  try {
    const transporter = hasGmail() ? await createOAuth2Transporter() : createSmtpTransporter();
    const sender = hasGmail() ? CONFIG.GMAIL_SENDER : CONFIG.EMAIL;
    await transporter.sendMail({ from: `"Hopover" <${sender}>`, ...message });
    return true;
  } catch (error) {
    console.error(`❌ Failed to send email "${message.subject}"`, error);
    return false;
  }
};
