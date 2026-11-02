import { COLOR_TOLERANCE, deltaE, findPlaceholders, firstFamily, handleFamily, labelSet, squash } from "./fidelity";

import { CapturedPage } from "../designer/types";
import { FidelityCheck } from "../../../models/types";
import { Page } from "playwright-core";
import { Snapshot } from "../snapshot";
import { toHex } from "../designer/colors";
import { toShopifyFont } from "../designer/fonts";

/**
 * Storefront checks: what the live Shopify page actually shows (read from
 * the DOM of the Dawn theme), against what the Designer captured on the
 * Squarespace site. Reading happens in the browser (INSPECT_SCRIPT); judging
 * is a pure function (buildChecks) so it can be tested without a browser.
 */

/** Facts read from one rendered Shopify page (desktop). */
export interface StorefrontFacts {
  /** Visible text (innerText), one block per line. */
  text: string;
  /** Header shows an <img> logo (not just the shop name as text). */
  hasLogoImage: boolean;
  /** Shop name text in the header when there is no logo image. */
  headerTitle: string;
  bodyBackground: string;
  /** Dawn's --font-heading-family / --font-body-family, as set by the theme settings. */
  fontVars: { heading: string; body: string };
  /** Computed font-family of the first heading in <main> and of <body>. */
  computedFonts: { heading: string; body: string };
  /** Top-level header menu labels (desktop inline menu, else the drawer). */
  menuLabels: string[];
  /** First section of <main>. */
  firstSection?: { id: string; banner: boolean; hasImage: boolean };
  /** Product cards in <main> that link to a real product. */
  productCards: number;
  /** Labels of buttons and button-styled links in <main>. */
  buttonLabels: string[];
}

/** Runs in the page (a string, so the server's TS lib/DOM settings don't matter). */
export const INSPECT_SCRIPT = `(() => {
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const text = (el) => (el ? (el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim() : "");
  const header = document.querySelector(".header-wrapper, header, .section-header") || document.body;
  const logo = [...header.querySelectorAll("img.header__heading-logo, .header__heading-logo-wrapper img, .header__heading img")]
    .find((img) => img.complete && img.naturalWidth > 0 && visible(img));
  const root = getComputedStyle(document.documentElement);
  const main = document.querySelector("main") || document.body;
  const firstHeading = [...main.querySelectorAll("h1, h2")].find(visible);
  let items = [...document.querySelectorAll(".header__inline-menu .list-menu--inline > li")];
  if (!items.length) items = [...document.querySelectorAll(".menu-drawer__menu > li")];
  const menuLabels = items.map((li) => text(li.querySelector("a, summary"))).filter(Boolean);
  const section = main.querySelector(".shopify-section");
  const banner = !!section && (/image[-_]banner|slideshow/i.test(section.id) || !!section.querySelector(".banner, slideshow-component"));
  const sectionImage = !!section && [...section.querySelectorAll("img")].some((img) => img.naturalWidth > 0 || img.getAttribute("src"));
  const cards = new Set(
    [...main.querySelectorAll(".product-card-wrapper a[href*='/products/'], .card-wrapper a[href*='/products/']")]
      .map((a) => a.getAttribute("href").split("?")[0]),
  );
  const buttonLabels = [...main.querySelectorAll("a.button, button.button, .button")]
    .filter((el) => !el.closest(".quick-add, product-form, .product-form"))
    .map(text)
    .filter(Boolean);
  return {
    text: document.body.innerText || "",
    hasLogoImage: !!logo,
    headerTitle: logo ? "" : text(header.querySelector(".header__heading-link, .header__heading")),
    // What the visitor sees behind the page: body, else <html>, else Dawn's scheme colour, else the browser's white.
    bodyBackground: (() => {
      const opaque = (c) => c && !/^rgba\\(.*,\\s*0\\)$|^transparent$/.test(c);
      const body = getComputedStyle(document.body).backgroundColor;
      if (opaque(body)) return body;
      const html = root.backgroundColor;
      if (opaque(html)) return html;
      const scheme = getComputedStyle(document.body).getPropertyValue("--color-background").trim();
      return scheme ? "rgb(" + scheme + ")" : "rgb(255, 255, 255)";
    })(),
    fontVars: {
      heading: root.getPropertyValue("--font-heading-family").trim(),
      body: root.getPropertyValue("--font-body-family").trim(),
    },
    computedFonts: {
      heading: firstHeading ? getComputedStyle(firstHeading).fontFamily : "",
      body: getComputedStyle(document.body).fontFamily,
    },
    menuLabels,
    firstSection: section ? { id: section.id, banner, hasImage: sectionImage } : undefined,
    productCards: cards.size,
    buttonLabels: [...new Set(buttonLabels)],
  };
})()`;

export const inspectStorefront = async (page: Page): Promise<StorefrontFacts> => (await page.evaluate(INSPECT_SCRIPT)) as StorefrontFacts;

const list = (labels: string[], max = 6) => (labels.length ? labels.slice(0, max).join(", ") + (labels.length > max ? ", …" : "") : "none");

/** Share of `wanted` labels found in `have` (case/punctuation ignored). */
const overlap = (wanted: string[], have: string[]) => {
  const set = labelSet(have);
  const keys = [...labelSet(wanted)];
  return { found: keys.filter((k) => set.has(k)).length, total: keys.length };
};

/** Dawn's default main menu: a sign the merchant's menu never made it across. */
const DAWN_DEFAULT_MENU = new Set(["home", "catalog", "contact"]);

/** Social share links the Designer reads as buttons ("Facebook0", "Pinterest0"). */
const SHARE_LABEL = /^(facebook|twitter|x|tumblr|pinterest|linkedin|email)\d*$/i;

export interface CheckInput {
  /** Rendered Shopify pages by role ("home" is the one most checks read). */
  facts: Record<string, StorefrontFacts>;
  /** The Designer's capture of the same pages on Squarespace. */
  design: CapturedPage[];
  snapshot: Pick<Snapshot, "navigation">;
}

/**
 * Storefront checks. A check that does not apply (e.g. no hero on the source
 * home page) is left out rather than counted as passed.
 */
export const buildChecks = ({ facts, design, snapshot }: CheckInput): FidelityCheck[] => {
  const shop = facts.home;
  const source = design.find((p) => p.role === "home") ?? design[0];
  const checks: FidelityCheck[] = [];
  if (!shop || !source) return checks;

  // Logo: an image if the source had one, else at least the shop name.
  if (source.header.logoUrl) {
    checks.push({
      key: "logo",
      ok: shop.hasLogoImage,
      detail: shop.hasLogoImage ? "Logo image in the header" : `Header shows text "${shop.headerTitle || "(empty)"}" instead of the logo image`,
    });
  } else {
    const ok = shop.hasLogoImage || !!shop.headerTitle;
    checks.push({ key: "logo", ok, detail: ok ? "Shop name or logo in the header" : "Header has no logo or shop name" });
  }

  // Colours: page background within a small ΔE.
  const dE = deltaE(shop.bodyBackground, source.colors.background);
  checks.push({
    key: "colors",
    ok: dE <= COLOR_TOLERANCE,
    detail: `Background ${toHex(shop.bodyBackground)} vs ${toHex(source.colors.background)} on the source (ΔE ${Number.isFinite(dE) ? dE.toFixed(1) : "n/a"})`,
  });

  // Fonts: the theme's font settings match what the Designer chose.
  const headingChoice = toShopifyFont(source.fonts.heading.family, source.fonts.heading.weight, "heading");
  const bodyChoice = toShopifyFont(source.fonts.body.family, source.fonts.body.weight, "body");
  const expected = { heading: headingChoice.handle, body: bodyChoice.handle };
  const actual = {
    heading: shop.fontVars.heading || shop.computedFonts.heading,
    body: shop.fontVars.body || shop.computedFonts.body,
  };
  const headingOk = firstFamily(actual.heading) === handleFamily(expected.heading);
  const bodyOk = firstFamily(actual.body) === handleFamily(expected.body);
  const fontName = (stack: string) => (stack.split(",")[0] ?? "").replace(/["']/g, "").trim() || "(none)";
  checks.push({
    key: "fonts",
    ok: headingOk && bodyOk,
    detail: `Headings ${fontName(actual.heading)} (want ${headingChoice.family}), body ${fontName(actual.body)} (want ${bodyChoice.family})`,
  });

  // Menu: top-level labels come from the source's header navigation.
  const sourceMenu = snapshot.navigation.header.map((l) => l.label);
  if (sourceMenu.length) {
    const { found } = overlap(shop.menuLabels, sourceMenu);
    const shopKeys = [...labelSet(shop.menuLabels)];
    const isDawnDefault = shopKeys.length > 0 && shopKeys.every((k) => DAWN_DEFAULT_MENU.has(k)) && shopKeys.includes("catalog");
    const ok = shopKeys.length > 0 && !isDawnDefault && found / shopKeys.length >= 0.7 && found >= Math.min(2, labelSet(sourceMenu).size);
    const sourceKeys = labelSet(sourceMenu);
    const extra = shop.menuLabels.filter((l) => !sourceKeys.has(squash(l)));
    checks.push({
      key: "menu",
      ok,
      detail: isDawnDefault
        ? `Dawn's default menu (${list(shop.menuLabels)})`
        : `${found} of ${shopKeys.length} menu items are on the source menu${extra.length ? ` · not on the source: ${list(extra)}` : ""}`,
    });
  }

  // Hero: if the source home opens with a banner, so should Shopify.
  const first = source.sections[0];
  if (first && (first.kind === "image_banner" || first.hasBackgroundMedia || first.backgroundImage)) {
    const ok = !!shop.firstSection?.banner && !!shop.firstSection?.hasImage;
    checks.push({
      key: "hero",
      ok,
      detail: ok ? "Home opens with an image banner" : `Home opens with ${shop.firstSection?.id || "no section"}${shop.firstSection?.banner ? " (no image)" : ""}`,
    });
  }

  // Placeholders: none of Dawn's default texts on any checked page.
  const found = Object.entries(facts).flatMap(([role, f]) => findPlaceholders(f.text).map((p) => `"${p}" (${role})`));
  checks.push({ key: "placeholders", ok: !found.length, detail: found.length ? `Dawn placeholder text: ${list(found, 5)}` : "No Dawn placeholder text" });

  // Products: a product grid on the source home → products on the Shopify home.
  if (source.sections.some((s) => s.kind === "product_grid" || s.productLinks > 0)) {
    checks.push({
      key: "products",
      ok: shop.productCards >= 1,
      detail: `${shop.productCards} product card${shop.productCards === 1 ? "" : "s"} on the home page`,
    });
  }

  // Buttons: most of the source home's button labels appear on Shopify.
  const sourceButtons = source.sections.flatMap((s) => s.buttons.map((b) => b.label)).filter((l) => !SHARE_LABEL.test(l.trim()));
  if (sourceButtons.length) {
    const { found: matched, total } = overlap(sourceButtons, shop.buttonLabels);
    checks.push({
      key: "buttons",
      ok: total > 0 && matched / total >= 0.5,
      detail: `${matched} of ${total} source button labels found · Shopify: ${list(shop.buttonLabels)}`,
    });
  }

  return checks;
};
