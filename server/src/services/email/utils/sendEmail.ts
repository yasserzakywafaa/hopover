import CONFIG from "../../../config";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import type { Transporter } from "nodemailer";
import nodeMailer from "nodemailer";

/** SMTP transport (Zoho Mail): port 465 uses implicit TLS, any other port (587) upgrades with STARTTLS. */
export function createSmtpTransporter(): Transporter<SMTPTransport.SentMessageInfo> {
  const port = parseInt(CONFIG.SMTP_PORT ?? "587", 10);
  return nodeMailer.createTransport({
    host: CONFIG.SMTP,
    port,
    secure: port === 465,
    auth: {
      user: CONFIG.EMAIL,
      pass: CONFIG.EMAIL_PASSWORD,
    },
  });
}
