// Handlebars sources for every transactional email, built on the shared
// Swissli-style layout. {{var}} is HTML-escaped by Handlebars.

import { EMAIL, button, emailLayout, field, label, row } from "./layout";

const h1 = (html: string) =>
  `<h1 class="h1 text-ink" style="margin:12px 0 0;font-family:${EMAIL.sans};font-size:30px;line-height:36px;font-weight:700;letter-spacing:-0.8px;color:${EMAIL.ink};">${html}</h1>`;

const lead = (html: string) =>
  `<p class="text-body" style="margin:16px 0 0;font-family:${EMAIL.sans};font-size:16px;line-height:25px;color:${EMAIL.body};">${html}</p>`;

const note = (html: string, margin = "0 0 20px") =>
  `<p class="text-body" style="margin:${margin};font-family:${EMAIL.sans};font-size:15px;line-height:23px;color:${EMAIL.body};">${html}</p>`;

const signoff = `<p class="text-body" style="margin:24px 0 0;font-family:${EMAIL.sans};font-size:15px;line-height:23px;color:${EMAIL.body};">Best regards,<br /><strong class="text-ink" style="color:${EMAIL.ink};">The {{siteName}} team</strong></p>`;

const intro = (kicker: string, heading: string, text: string) =>
  row(`${label(kicker, EMAIL.red)}${h1(heading)}${lead(text)}`, "36px 40px 32px", false);

const steps = (title: string, items: string[]) =>
  row(
    `${label(title)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;">
      ${items
        .map(
          (step, i) => `<tr>
        <td width="36" valign="top" class="line" style="padding:12px 0;border-top:1px solid ${EMAIL.line};font-family:${EMAIL.mono};font-size:12px;line-height:22px;color:${EMAIL.red};">0${i + 1}</td>
        <td valign="top" class="line text-ink" style="padding:12px 0;border-top:1px solid ${EMAIL.line};font-family:${EMAIL.sans};font-size:15px;line-height:22px;color:${EMAIL.ink};">${step}</td>
      </tr>`,
        )
        .join("")}
    </table>`,
  );

const fields = (inner: string) =>
  row(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${inner}</table>`,
    "0 40px",
    false,
  );

export const contactUserConfirmation = emailLayout({
  title: "Message received — Hopover",
  preheader: "Thanks, {{name}}. Your message is with the team.",
  kicker: "Message received",
  rows: `
    ${intro("Confirmation", "Thanks, {{name}}.<br />Your message is with the team.", "We read every message ourselves and reply within one working day. Here is a copy of what you sent.")}
    ${fields(`${field("Subject", "{{subject}}")}${field("Message", "{{message}}", "white-space:pre-wrap;word-wrap:break-word;")}`)}
    ${steps("What happens next", [
      "A person reads your message, not a bot.",
      "We reply within one working day.",
      "Questions about a large store get a written quote.",
    ])}
    ${row(`${note("In the meantime, see how a move works.")}${button("{{appUrl}}", "Visit Hopover")}${signoff}`)}
    ${row(label("Sent {{submittedAt}}"), "16px 40px")}
  `,
});

export const contactAdminNotification = emailLayout({
  title: "New enquiry — Hopover",
  preheader: "{{name}} wrote in: {{subject}}",
  kicker: "New enquiry",
  rows: `
    ${intro("Contact form", "New message from {{name}}.", "Someone wrote in through the Hopover contact form. Reply straight to them from here.")}
    ${fields(`
      ${field("Name", "{{name}}")}
      ${field("Email", `<a href="mailto:{{email}}" style="color:${EMAIL.ink};text-decoration:underline;" class="text-ink">{{email}}</a>`)}
      ${field("Subject", "{{subject}}")}
      ${field("Message", "{{message}}", "white-space:pre-wrap;word-wrap:break-word;")}
      ${field("Submitted", "{{submittedAt}}")}
    `)}
    ${row(button("mailto:{{email}}", "Reply to {{name}}"))}
  `,
});

export const moveStarted = emailLayout({
  title: "We're rebuilding {{storeHost}} on Shopify — Hopover",
  preheader: "Your preview has started. Keep this link private.",
  kicker: "Preview started",
  rows: `
    ${intro("Your move", "We're rebuilding<br />{{storeHost}} on Shopify.", "Your preview usually takes about 15 minutes. You will see it before you pay for anything.")}
    ${steps("What happens next", [
      "We read your public store pages and products.",
      "We rebuild the design on a Shopify theme.",
      "We email you when your preview is ready.",
    ])}
    ${row(`${note("Follow the progress on your private page. Anyone with this link can see it, so keep it to yourself.")}${button("{{statusUrl}}", "Follow your preview")}${signoff}`)}
  `,
});

export const previewReady = emailLayout({
  title: "Your Shopify preview of {{storeHost}} is ready — Hopover",
  preheader: "Your preview is ready to open.",
  kicker: "Preview ready",
  rows: `
    ${intro("Your move", "Your preview of<br />{{storeHost}} is ready.", "Open it, look around, and decide. Nothing is charged until you say so.")}
    ${row(`${note("Your private preview page:")}${button("{{statusUrl}}", "Open your preview")}${signoff}`)}
  `,
});

export const paymentReceived = emailLayout({
  title: "Payment received for {{storeHost}} — Hopover",
  preheader: "Thanks. Next: connect your Shopify store.",
  kicker: "Payment received",
  rows: `
    ${intro("Your move", "Thanks, we've received<br />your payment.", "Your {{planName}} move for {{storeHost}} is paid ({{amount}}). One step left before we start.")}
    ${steps("What to do now", [
      "Open your private page.",
      "Connect your Shopify store (or start a free Shopify trial).",
      "Optional: add your Squarespace API key or product CSV so hidden products come too.",
      "Press Start. We email you when your store is moved.",
    ])}
    ${row(`${button("{{statusUrl}}", "Connect your Shopify store")}${signoff}`)}
  `,
});

export const freeMoveClaimed = emailLayout({
  title: "Your free move for {{storeHost}} is confirmed — Hopover",
  preheader: "Nothing to pay. Next: connect your Shopify store.",
  kicker: "Free move confirmed",
  rows: `
    ${intro("Your move", "Your free move<br />is confirmed.", "Your move for {{storeHost}} is free under our launch offer. There is nothing to pay. We hold your free spot for 7 days, so start your move before then.")}
    ${steps("What to do now", [
      "Open your private page.",
      "Connect your Shopify store (or start a free Shopify trial).",
      "Optional: add your Squarespace API key or product CSV so hidden products come too.",
      "Press Start. We email you when your store is moved.",
    ])}
    ${row(`${button("{{statusUrl}}", "Connect your Shopify store")}${signoff}`)}
  `,
});

export const fullMoveStarted = emailLayout({
  title: "We're moving {{storeHost}} into {{shop}} — Hopover",
  preheader: "Your full move has started.",
  kicker: "Move started",
  rows: `
    ${intro("Your move", "We're moving {{storeHost}}<br />into your Shopify store.", "Products, pages, blog, menus, redirects and your design go into {{shop}}. Your theme is installed unpublished, so nothing changes for your visitors until you publish it.")}
    ${row(`${note("Follow it live on your private page:")}${button("{{statusUrl}}", "Follow your move")}${signoff}`)}
  `,
});

export const storeMoved = emailLayout({
  title: "{{storeHost}} is on Shopify — Hopover",
  preheader: "Your store is moved. Here's what's left for you.",
  kicker: "Store moved",
  rows: `
    ${intro("Your move", "Your store is on Shopify.", "Everything we could move is in {{shop}}: {{productsMoved}} products, {{pages}} pages, {{articles}} blog posts and {{redirects}} redirects. Your theme is waiting, unpublished.")}
    ${steps("Your last steps", [
      "Look through your new store and theme.",
      "Publish the theme when you're happy.",
      "Turn on payments and shipping in Shopify.",
      "Connect your domain: your redirects start working then.",
    ])}
    ${row(`${button("{{statusUrl}}", "See your handover checklist")}${signoff}`)}
  `,
});

export const moveFailedAdmin = emailLayout({
  title: "Move failed — Hopover",
  preheader: "Move {{moveId}} failed at {{step}}",
  kicker: "Needs a person",
  rows: `
    ${intro("Move failed", "{{storeHost}} failed at {{step}}.", "Nothing was sent to the merchant. Look at it, then retry or reply by hand.")}
    ${fields(`
      ${field("Move", "{{moveId}}")}
      ${field("Store", "{{sourceUrl}}")}
      ${field("Merchant", "{{merchantEmail}}")}
      ${field("Error", "{{error}}", "white-space:pre-wrap;word-wrap:break-word;")}
    `)}
    ${row(label("Sent {{submittedAt}}"), "16px 40px")}
  `,
});

export const EMAIL_TEMPLATES = {
  contactUserConfirmation,
  contactAdminNotification,
  moveStarted,
  previewReady,
  paymentReceived,
  freeMoveClaimed,
  fullMoveStarted,
  storeMoved,
  moveFailedAdmin,
} as const;

export type EmailTemplateName = keyof typeof EMAIL_TEMPLATES;
