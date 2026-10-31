// Shared shell for transactional emails, ported from swissli-website so both
// products look identical. Email-client safe: table layout, inline styles,
// 600px max width. A <style> block adds dark mode and mobile tweaks.

import CONFIG from "../../../config";

/** Same brand tokens as web/src/application/shared/themes.ts. */
const ink = "#121212";
const inkRaised = "#181817";
const line = "#3B3B39";
const muted = "#93938E";
const paper = "#FAFAF8";
const paperBody = "#3D3D3B";
const paperLine = "#D9D9D4";
const red = "#E3141B";
const stone = "#6A6A66";
const stoneLight = "#C9C9C4";
const white = "#FFFFFF";

const SITE_URL = CONFIG.APP_URL;
const SITE_NAME = "Hopover";
/** PNG, because Gmail and Outlook do not render SVG. Served from web/public. */
const EMAIL_LOGO_URL = `${SITE_URL}/brand/hopover-mark-email.png`;

/** Brand tokens for email clients (inline styles, no CSS variables). */
export const EMAIL = {
  ink,
  paper,
  card: white,
  red,
  stone,
  line: paperLine,
  body: paperBody,
  sans: "'Plus Jakarta Sans', Helvetica, Arial, sans-serif",
  mono: "'Geist Mono', 'SFMono-Regular', Menlo, Consolas, 'Courier New', monospace",
} as const;

const siteHost = SITE_URL.replace(/^https?:\/\//, "");

/** Small uppercase mono label, like the site's section labels. */
export const label = (text: string, color: string = EMAIL.stone) =>
  `<span${color === EMAIL.stone ? ' class="text-muted"' : ""} style="font-family:${EMAIL.mono};font-size:11px;line-height:16px;letter-spacing:1.6px;text-transform:uppercase;color:${color};">${text}</span>`;

/** One row of the card, separated from the previous one by a hairline. */
export const row = (content: string, padding = "28px 40px", rule = true) =>
  `<tr>
    <td class="pad line" style="padding:${padding};border-top:${rule ? 1 : 0}px solid ${EMAIL.line};">
      ${content}
    </td>
  </tr>`;

/** A labelled field: mono label above the value. */
export const field = (name: string, value: string, extraStyle = "") =>
  `<tr>
    <td class="line" style="padding:16px 0;border-top:1px solid ${EMAIL.line};">
      ${label(name)}
      <div class="text-ink" style="margin-top:6px;font-family:${EMAIL.sans};font-size:16px;line-height:24px;color:${EMAIL.ink};${extraStyle}">${value}</div>
    </td>
  </tr>`;

/** Bulletproof button (table-based, works in Outlook). */
export const button = (href: string, text: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td class="btn" bgcolor="${EMAIL.ink}" style="background-color:${EMAIL.ink};">
        <a class="btn-link" href="${href}" target="_blank" style="display:inline-block;padding:12px 20px;font-family:${EMAIL.sans};font-size:15px;line-height:20px;font-weight:600;color:${EMAIL.paper};text-decoration:none;">${text} &rarr;</a>
      </td>
    </tr>
  </table>`;

interface LayoutOptions {
  title: string;
  /** Hidden inbox preview text. */
  preheader: string;
  /** Mono label on the right of the header band. */
  kicker: string;
  /** Rows of the card (use row()). */
  rows: string;
}

/**
 * Ink header band with the cross mark tile, a Paper card of hairline rows,
 * and an Ink footer band. {{year}} is filled in when the template is compiled.
 */
export const emailLayout = ({ title, preheader, kicker, rows }: LayoutOptions) => `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <meta name="color-scheme" content="light dark" />
    <meta name="supported-color-schemes" content="light dark" />
    <title>${title}</title>
    <!--[if mso]>
    <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
    <style>body, table, td, a, div, span, p { font-family: Helvetica, Arial, sans-serif !important; }</style>
    <![endif]-->
    <!--[if !mso]><!-->
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
    <!--<![endif]-->
    <style>
      body { margin: 0 !important; padding: 0 !important; width: 100% !important; }
      a { text-decoration: none; }
      @media only screen and (max-width: 620px) {
        .container { width: 100% !important; }
        .pad { padding-left: 24px !important; padding-right: 24px !important; }
        .h1 { font-size: 26px !important; line-height: 32px !important; }
      }
      @media (prefers-color-scheme: dark) {
        .bg-page { background-color: ${ink} !important; }
        .bg-card { background-color: ${inkRaised} !important; }
        .text-ink { color: ${paper} !important; }
        .text-body { color: ${stoneLight} !important; }
        .text-muted { color: ${muted} !important; }
        .line { border-color: ${line} !important; }
        .frame { border-color: ${stone} !important; }
        .btn { background-color: ${paper} !important; }
        .btn-link { color: ${ink} !important; }
      }
      [data-ogsc] .bg-page { background-color: ${ink} !important; }
      [data-ogsc] .bg-card { background-color: ${inkRaised} !important; }
      [data-ogsc] .text-ink { color: ${paper} !important; }
      [data-ogsc] .text-body { color: ${stoneLight} !important; }
      [data-ogsc] .line { border-color: ${line} !important; }
    </style>
  </head>
  <body class="bg-page" style="margin:0;padding:0;background-color:${EMAIL.paper};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preheader}</div>
    <table role="presentation" class="bg-page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${EMAIL.paper}" style="background-color:${EMAIL.paper};">
      <tr>
        <td align="center" style="padding:32px 12px;">
          <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
          <table role="presentation" class="container frame" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;border:1px solid ${EMAIL.stone};">
            <!-- Header band -->
            <tr>
              <td bgcolor="${EMAIL.ink}" style="background-color:${EMAIL.ink};border-top:4px solid ${EMAIL.red};padding:0;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td width="64" valign="middle" style="padding:8px;">
                      <a href="${SITE_URL}" target="_blank" style="display:block;">
                        <img src="${EMAIL_LOGO_URL}" width="48" height="48" alt="Hopover" style="display:block;width:48px;height:48px;border:0;outline:none;color:${EMAIL.paper};font-family:${EMAIL.sans};font-size:10px;" />
                      </a>
                    </td>
                    <td valign="middle" style="padding:0 0 0 16px;border-left:1px solid ${line};">
                      <span style="font-family:${EMAIL.sans};font-size:15px;line-height:20px;font-weight:700;color:${EMAIL.paper};letter-spacing:-0.2px;">${SITE_NAME}</span>
                    </td>
                    <td align="right" valign="middle" class="pad" style="padding:0 24px;">
                      ${label(kicker, muted)}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <!-- Card -->
            <tr>
              <td class="bg-card" bgcolor="${EMAIL.card}" style="background-color:${EMAIL.card};">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  ${rows}
                </table>
              </td>
            </tr>
            <!-- Footer band -->
            <tr>
              <td bgcolor="${EMAIL.ink}" class="pad" style="background-color:${EMAIL.ink};padding:24px 40px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="font-family:${EMAIL.sans};font-size:13px;line-height:20px;color:${stoneLight};">
                      &copy; {{year}} ${SITE_NAME}<br />
                      <a href="${SITE_URL}" target="_blank" style="color:${EMAIL.paper};text-decoration:underline;">${siteHost}</a>
                    </td>
                    <td align="right" valign="bottom" style="font-family:${EMAIL.mono};font-size:10px;line-height:16px;letter-spacing:1.6px;text-transform:uppercase;color:${muted};">
                      Read <span style="color:${EMAIL.red};">+</span> Design <span style="color:${EMAIL.red};">+</span> Move <span style="color:${EMAIL.red};">+</span> Check
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
          <!--[if mso]></td></tr></table><![endif]-->
        </td>
      </tr>
    </table>
  </body>
</html>`;
