import { beforeEach, describe, expect, it, vi } from "vitest";

const sendMailSpy = vi.fn();
const createTransport = vi.fn(() => ({ sendMail: sendMailSpy }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));

// The real config object (templates read it at import); each test overrides the email settings.
const CONFIG = (await import("../../../config")).default as unknown as Record<string, string | undefined>;

const { deliverMail, getAdminEmail, isEmailConfigured, sendMail } = await import("../mailer");
const { handleContactSupport } = await import("../../contact/contactService");

const message = { to: "user@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi" };

describe("mailer (SMTP)", () => {
  beforeEach(() => {
    sendMailSpy.mockReset().mockResolvedValue({});
    createTransport.mockClear();
    Object.assign(CONFIG, {
      SMTP: "smtppro.zoho.eu",
      SMTP_PORT: "465",
      EMAIL: "info@hopover.net",
      EMAIL_PASSWORD: "app-password",
      APP_URL: "https://hopover.net",
    });
  });

  it("uses Zoho SMTP with implicit TLS on 465 and sends from the mailbox", async () => {
    expect(await sendMail(message)).toBe(true);
    expect(createTransport).toHaveBeenCalledWith({
      host: "smtppro.zoho.eu",
      port: 465,
      secure: true,
      auth: { user: "info@hopover.net", pass: "app-password" },
    });
    expect(sendMailSpy).toHaveBeenCalledWith({ from: '"Hopover" <info@hopover.net>', ...message });
  });

  it("uses STARTTLS on 587", async () => {
    CONFIG.SMTP_PORT = "587";
    await sendMail(message);
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 587, secure: false }));
  });

  it("skips (sendMail) or throws (deliverMail) when SMTP is not configured", async () => {
    CONFIG.EMAIL_PASSWORD = undefined;
    expect(isEmailConfigured()).toBe(false);
    expect(await sendMail(message)).toBe(false);
    await expect(deliverMail(message)).rejects.toThrow(/Email configuration error/);
    expect(sendMailSpy).not.toHaveBeenCalled();
  });

  it("sendMail logs and returns false on SMTP errors; deliverMail rethrows", async () => {
    sendMailSpy.mockRejectedValue(new Error("535 Authentication Failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendMail(message)).toBe(false);
    await expect(deliverMail(message)).rejects.toThrow("535");
  });

  it("admin inbox is the SMTP mailbox", () => {
    expect(getAdminEmail()).toBe("info@hopover.net");
  });

  it("contact form sends the admin notice (reply-to visitor) and the visitor confirmation", async () => {
    await handleContactSupport({ name: "Ana", email: "ana@example.com", subject: "Move", message: "Hello" });
    expect(sendMailSpy).toHaveBeenCalledTimes(2);
    const [admin, user] = sendMailSpy.mock.calls.map(([m]) => m);
    expect(admin).toMatchObject({
      from: '"Hopover" <info@hopover.net>',
      to: "info@hopover.net",
      subject: "New Contact Form Submission: Move",
      replyTo: "ana@example.com",
    });
    expect(user).toMatchObject({
      from: '"Hopover" <info@hopover.net>',
      to: "ana@example.com",
      subject: "Thank you for contacting us!",
    });
    expect(admin.html).toContain("Ana");
    expect(user.text).toContain("Ana");
  });

  it("contact form fails loudly when SMTP fails", async () => {
    sendMailSpy.mockRejectedValue(new Error("553 Sender is not allowed to relay"));
    await expect(
      handleContactSupport({ name: "Ana", email: "ana@example.com", subject: "Move", message: "Hello" }),
    ).rejects.toThrow("553");
  });
});
