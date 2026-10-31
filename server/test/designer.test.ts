import assert from "node:assert/strict";
import { buildDawnTheme } from "../src/services/pipeline/designer/dawnTheme";
import { classifySection } from "../src/services/pipeline/designer/classify";
import { CapturedSection, DesignCapture } from "../src/services/pipeline/designer/types";
import { test } from "node:test";
import { toHex } from "../src/services/pipeline/designer/colors";
import { toShopifyFont } from "../src/services/pipeline/designer/fonts";

const section = (over: Partial<CapturedSection>): CapturedSection => ({
  index: 0, top: 0, height: 500, background: "rgb(255, 255, 255)", headings: [], paragraphs: [], buttons: [], images: [],
  hasEmailForm: false, hasAccordion: false, productLinks: 0, hasVideo: false, textAlign: "left", columns: 1, kind: "rich_text", ...over,
});

test("colours: rgb/rgba to hex", () => {
  assert.equal(toHex("rgb(246, 243, 236)"), "#f6f3ec");
  assert.equal(toHex("rgba(0, 0, 0, 0.5)"), "#808080");
  assert.equal(toHex(undefined, "#123456"), "#123456");
});

test("fonts: library fonts kept, Adobe fonts swapped", () => {
  assert.deepEqual(toShopifyFont("Manrope", 400, "heading"), { handle: "manrope_n4", sourceFamily: "Manrope", swapped: false });
  assert.equal(toShopifyFont("adobe-garamond-pro", 700, "heading").handle, "eb_garamond_n7");
  assert.equal(toShopifyFont("some-unknown-serif", 400, "body").handle, "lora_n4");
  assert.equal(toShopifyFont("Totally Unknown", 400, "body").handle, "assistant_n4");
  assert.deepEqual(toShopifyFont("sans-serif", 400, "body"), { handle: "helvetica_n4", sourceFamily: "sans-serif", swapped: false });
  assert.equal(toShopifyFont("roc-grotesk-sans", 400, "body").handle.startsWith("lora"), false);
});

test("classifier: banner, products, newsletter, image with text", () => {
  assert.equal(classifySection(section({ backgroundImage: "x.jpg", headings: ["Hello"] }), true), "image_banner");
  assert.equal(classifySection(section({ productLinks: 6, images: [] }), false), "product_grid");
  assert.equal(classifySection(section({ hasEmailForm: true, headings: ["Join"] }), false), "newsletter");
  assert.equal(classifySection(section({ images: [{ url: "a", widthRatio: 0.4 }], paragraphs: ["About us"] }), false), "image_with_text");
  assert.equal(classifySection(section({}), false), "spacer");
});

test("Dawn theme: schemes, fonts, sections and image references", () => {
  const capture: DesignCapture = {
    sourceUrl: "https://example.com",
    capturedAt: "",
    pages: [{
      role: "home", url: "https://example.com/", title: "Example",
      colors: { background: "rgb(246, 243, 236)", text: "rgb(54, 48, 42)", heading: "rgb(54, 48, 42)", link: "rgb(54, 48, 42)", buttonBackground: "rgb(54, 48, 42)", buttonText: "rgb(255, 255, 255)", headerBackground: "rgb(246, 243, 236)", headerText: "rgb(54, 48, 42)", footerBackground: "rgb(20, 20, 20)", footerText: "rgb(255, 255, 255)" },
      fonts: { heading: { family: "Manrope", weight: 600 }, body: { family: "Nunito Sans", weight: 400 } },
      header: { logoUrl: "https://cdn/logo.png", logoWidthPx: 160, logoPosition: "left", navPosition: "right", sticky: false, heightPx: 80 },
      footer: { text: "", links: [], socialLinks: ["https://instagram.com/x"] },
      sections: [section({ kind: "image_banner", backgroundImage: "https://cdn/hero.jpg", headings: ["Hi"], buttons: [{ label: "Shop", href: "/shop" }] }), section({ index: 1, kind: "product_grid", productLinks: 4 })],
      usesAdobeFonts: false,
      screenshots: { desktop: "", mobile: "" },
    }],
  };
  const theme = buildDawnTheme(capture, "shop");
  const settings = (theme.files["config/settings_data.json"] as any).current;
  assert.equal(settings.type_header_font, "manrope_n7");
  assert.equal(settings.color_schemes["scheme-1"].settings.background, "#f6f3ec");
  assert.equal(settings.color_schemes["scheme-2"].settings.background, "#141414"); // footer
  assert.equal(settings.logo, "hopover-image:https://cdn/logo.png");
  assert.equal(settings.social_instagram_link, "https://instagram.com/x");
  const index = theme.files["templates/index.json"] as any;
  assert.deepEqual(index.order, ["image_banner_1", "featured_collection_2"]);
  assert.equal(index.sections.image_banner_1.settings.image, "hopover-image:https://cdn/hero.jpg");
  assert.equal(index.sections.featured_collection_2.settings.collection, "hopover-collection:shop");
  assert.deepEqual(theme.images.sort(), ["https://cdn/hero.jpg", "https://cdn/logo.png"]);
});
