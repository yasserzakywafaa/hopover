import assert from "node:assert/strict";
import { buildDawnTheme, buildSection, headingSize } from "../src/services/pipeline/designer/dawnTheme";
import { CapturedPage, CapturedSection, DesignCapture } from "../src/services/pipeline/designer/types";
import { parsePushResult } from "../src/services/shopify/themeCli";
import { test } from "node:test";

const section = (over: Partial<CapturedSection>): CapturedSection => ({
  index: 0, top: 0, height: 500, background: "rgb(227, 224, 216)", headings: [], paragraphs: [], buttons: [], images: [],
  hasEmailForm: false, hasAccordion: false, productLinks: 0, hasVideo: false, textAlign: "center", columns: 1, kind: "rich_text", ...over,
});
const schemeFor = () => "scheme-1";
const img = (url?: string) => (url ? `hopover-image:${url}` : "");

test("image banner: one text block, explicit second button label", () => {
  const [banner] = buildSection(
    section({ kind: "image_banner", backgroundImage: "hero.jpg", headings: ["Handmade Ceramics", "For your home"], paragraphs: ["Crafted in VA"], buttons: [{ label: "SHOP NOW", href: "/shop" }] }),
    schemeFor, img, "hopover-collection:@featured", true,
  );
  const types = banner.block_order!.map((id) => banner.blocks![id].type);
  assert.deepEqual(types, ["heading", "text", "buttons"]);
  assert.equal(banner.blocks!.buttons.settings.button_label_2, "");
});

test("multicolumn never falls back to Dawn's demo labels", () => {
  const out = buildSection(
    section({ kind: "multicolumn", columns: 3, images: [1, 2, 3].map((i) => ({ url: `${i}.jpg`, widthRatio: 0.3 })),
      columnItems: [1, 2, 3].map((i) => ({ image: `${i}.jpg`, text: `Text ${i}`, button: { label: `GO ${i}`, href: "/" } })) }),
    schemeFor, img, "",
  );
  const mc = out.find((s) => s.type === "multicolumn")!;
  assert.equal(mc.settings.button_label, "");
  assert.equal(mc.blocks!.column_2.settings.link_label, "GO 2");
  assert.equal(mc.blocks!.column_1.settings.title, "");
});

test("copy above a picture row comes first", () => {
  const out = buildSection(
    section({ kind: "gallery", textFirst: true, columns: 4, headings: ["Our Studio"], paragraphs: ["Words"], images: [1, 2, 3, 4].map((i) => ({ url: `${i}.jpg`, widthRatio: 0.24 })) }),
    schemeFor, img, "",
  );
  assert.deepEqual(out.map((s) => s.type), ["rich-text", "multicolumn"]);
  assert.equal(out[1].settings.columns_desktop, 4);
});

test("heading sizes map to Dawn classes", () => {
  assert.equal(headingSize(28), "h2");
  assert.equal(headingSize(42), "h1");
  assert.equal(headingSize(70), "hxxl");
});

test("widget-only sections and the heading that introduced them are dropped; ranges are on step", () => {
  const page = {
    role: "home", url: "https://x.com/", title: "", usesAdobeFonts: false, screenshots: { desktop: "", mobile: "" },
    colors: { background: "rgb(227,224,216)", text: "rgb(120,112,100)", heading: "rgb(0,0,0)", link: "rgb(0,0,0)", headerBackground: "rgb(227,224,216)", headerText: "rgb(0,0,0)", footerBackground: "rgb(175,159,146)", footerText: "rgb(255,255,255)" },
    fonts: { heading: { family: "adobe-garamond-pro", weight: 600 }, body: { family: "Roboto Condensed", weight: 300, sizePx: 19 } },
    header: { logoPosition: "left", navPosition: "right", sticky: false, heightPx: 98, logoWidthPx: 193 },
    footer: { text: "", links: [], socialLinks: [] },
    contentWidthPx: 1248,
    buttonStyle: { radiusPx: 300, borderPx: 0 },
    sections: [
      section({ index: 0, headings: ["BROWSE OUR CALENDAR"] }),
      section({ index: 1, kind: "rich_text", widgets: ["calendar"] }),
      section({ index: 2, headings: ["Visit Us"], paragraphs: ["Open daily"] }),
    ],
  } as unknown as CapturedPage;
  const theme = buildDawnTheme({ sourceUrl: "https://x.com", capturedAt: "", pages: [page] } as DesignCapture);
  const index = theme.files["templates/index.json"] as { order: string[]; sections: Record<string, { blocks?: Record<string, { settings: Record<string, unknown> }> }> };
  assert.equal(index.order.length, 1);
  assert.ok(theme.notes.some((n) => /calendar/.test(n)));
  const settings = (theme.files["config/settings_data.json"] as { current: Record<string, number | string> }).current;
  assert.equal(settings.body_scale, 120);
  assert.equal(settings.logo_width, 190);
  assert.equal(settings.buttons_radius, 40);
  assert.equal(settings.page_width, 1200);
  assert.equal(settings.type_header_font, "ebgaramond_n6");
  assert.equal(settings.animations_reveal_on_scroll, false);
  assert.ok(String(theme.files["assets/hopover.css"]).includes("letter-spacing"));
});

test("theme push result: errors are found after progress lines", () => {
  const out = [
    '{"type":"progress","status":"started"}',
    '{"theme":{"id":186195279949,"errors":{"config/settings_data.json":["\'eb_garamond_n7\' is not a valid font handle"]}}}',
  ].join("\n");
  const parsed = parsePushResult(out);
  assert.equal(parsed.theme?.id, 186195279949);
  assert.deepEqual(Object.keys(parsed.theme?.errors ?? {}), ["config/settings_data.json"]);
});

test("option names with ' / ' are made acceptable to Shopify", async () => {
  const { optionLabel } = await import("../src/services/pipeline/mover/mover");
  assert.equal(optionLabel("Size / Colour"), "Size - Colour");
  assert.equal(optionLabel("Size"), "Size");
});
