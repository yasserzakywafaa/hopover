import { CapturedPage, CapturedSection, DesignCapture, SectionKind } from "./types";
import { FontChoice, toShopifyFont } from "./fonts";
import { readableOn, sameColor, toHex } from "./colors";

/**
 * Builds a Dawn 16 (Online Store 2.0) theme configuration from the capture
 * (brief §5: start from a free theme, produce settings_data.json + template
 * JSON). Images are referenced as `hopover-image:<source url>`; the Mover
 * uploads them (fileCreate) and swaps in `shopify://shop_images/...`.
 * Collections are `hopover-collection:<handle>` (`@featured` = the collection
 * the Mover picks or creates for product grids).
 *
 * Every text setting is written explicitly: in a JSON template an omitted
 * setting falls back to Dawn's demo default ("Button label", "Multicolumn"…).
 */
export const IMAGE_REF = "hopover-image:";
export const COLLECTION_REF = "hopover-collection:";
export const FEATURED_COLLECTION = "@featured";

export interface PageTemplate {
  /** Source page URL (matches a Snapshot page). */
  sourceUrl: string;
  role: string;
  /** Shopify template suffix: templates/page.<suffix>.json */
  suffix: string;
}

export interface ThemeFiles {
  theme: "dawn";
  /** JSON files as objects; other files (CSS) as strings. */
  files: Record<string, unknown>;
  images: string[];
  notes: string[];
  sectionKinds: SectionKind[];
  pageTemplates: PageTemplate[];
  /** The home page's first product grid: the Mover fills the featured collection with these products. */
  homeGrid?: { title: string; productUrls: string[] };
}

interface Scheme {
  id: string;
  background: string;
  text: string;
  button: string;
  buttonLabel: string;
}

type ImgRef = (url?: string) => string;
type Block = { type: string; settings: Record<string, unknown> };
type Section = { type: string; settings: Record<string, unknown>; blocks?: Record<string, Block>; block_order?: string[] };

const html = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const para = (texts: string[]) => texts.map((t) => `<p>${html(t)}</p>`).join("");
/** Clamp to Dawn's range and snap to its step (Shopify rejects off-step values). */
const clamp = (value: number, min: number, max: number, step = 1) => Math.min(max, Math.max(min, Math.round(value / step) * step));

const SOCIAL_KEYS: [RegExp, string][] = [
  [/instagram\./, "social_instagram_link"],
  [/facebook\./, "social_facebook_link"],
  [/pinterest\./, "social_pinterest_link"],
  [/tiktok\./, "social_tiktok_link"],
  [/(twitter|x)\.com/, "social_twitter_link"],
  [/youtube\./, "social_youtube_link"],
  [/vimeo\./, "social_vimeo_link"],
  [/tumblr\./, "social_tumblr_link"],
  [/snapchat\./, "social_snapchat_link"],
];

/** Dawn heading classes at desktop width with heading_scale 100. */
const HEADING_PX: [string, number][] = [
  ["h2", 24],
  ["h1", 40],
  ["h0", 52],
  ["hxl", 62],
  ["hxxl", 72],
];
export const headingSize = (px?: number, fallback = "h1") =>
  px ? HEADING_PX.reduce((best, cur) => (Math.abs(cur[1] - px) < Math.abs(best[1] - px) ? cur : best))[0] : fallback;

const WIDGET_NAMES: Record<string, string> = {
  calendar: "a calendar",
  scheduling: "a booking/scheduling widget",
  embed: "embedded code",
  map: "a map",
  form: "a custom form",
  events: "an events list",
  widget: "a third-party widget",
};

const px = (value?: string) => {
  const n = parseFloat(value ?? "");
  return Number.isFinite(n) ? n : 0;
};

export const buildDawnTheme = (capture: DesignCapture, mainCollectionHandle?: string): ThemeFiles => {
  const home = capture.pages.find((p) => p.role === "home") ?? capture.pages[0];
  const notes: string[] = [];
  const images = new Set<string>();
  const img: ImgRef = (url) => {
    if (!url) return "";
    images.add(url);
    return `${IMAGE_REF}${url}`;
  };
  const collectionRef = `${COLLECTION_REF}${mainCollectionHandle ?? FEATURED_COLLECTION}`;

  // Colour schemes: keyed by background + text, so a dark banner with white text gets its own.
  const c = home.colors;
  const pageBg = toHex(c.background);
  const accent = toHex(c.buttonBackground, toHex(c.heading, "#121212"));
  const accentLabel = c.buttonText ? toHex(c.buttonText) : readableOn(accent);
  const schemes: Scheme[] = [];
  const schemeFor = (background: string | undefined, text?: string, overImage = false): string => {
    const bg = toHex(background, pageBg);
    // Source colours are the merchant's choice: keep them unless unreadable
    // (text over an image is judged against the image, not the background colour).
    const fg = overImage && text ? toHex(text) : readableOn(bg, text ? toHex(text) : toHex(c.text));
    const found = schemes.find((s) => sameColor(s.background, bg) && sameColor(s.text, fg));
    if (found) return found.id;
    if (schemes.length >= 12) return schemes.find((s) => sameColor(s.background, bg))?.id ?? "scheme-1";
    const id = `scheme-${schemes.length + 1}`;
    const buttonBg = sameColor(accent, bg) ? fg : accent;
    schemes.push({ id, background: bg, text: fg, button: buttonBg, buttonLabel: buttonBg === accent ? accentLabel : bg });
    return id;
  };
  const pageScheme = schemeFor(c.background, c.text);
  const headerScheme = schemeFor(c.headerBackground, c.headerText);
  const footerScheme = schemeFor(c.footerBackground, c.footerText);
  const announcementScheme = home.announcementColors ? schemeFor(home.announcementColors.background, home.announcementColors.text) : headerScheme;
  const badgeScheme = schemeFor(accent, accentLabel);

  // Fonts
  const headingFont: FontChoice = toShopifyFont(home.fonts.heading.family, home.fonts.heading.weight, "heading");
  const bodyFont: FontChoice = toShopifyFont(home.fonts.body.family, home.fonts.body.weight, "body");
  const fontsToReport = headingFont.sourceFamily === bodyFont.sourceFamily ? [headingFont] : [headingFont, bodyFont];
  for (const f of fontsToReport) {
    if (f.swapped && f.sourceFamily) {
      notes.push(`Font "${f.sourceFamily}" is not in Shopify's library${home.usesAdobeFonts ? " (it is an Adobe font)" : ""}: using ${f.family}, the closest match.`);
    }
  }

  // Templates: home, plus one page template per other captured content page.
  const kinds: SectionKind[] = [];
  const widgetNotes = new Set<string>();
  const buildTemplate = (page: CapturedPage) => {
    const sections: Record<string, Section> = {};
    const order: string[] = [];
    page.sections.forEach((section, i) => {
      for (const w of section.widgets ?? []) widgetNotes.add(`${WIDGET_NAMES[w] ?? w} (${page.role} page)`);
      // Headings that only introduced a widget we dropped (calendar, embed…) go too.
      const next = page.sections[i + 1];
      const orphan = (s: CapturedSection) => !s.paragraphs.length && !s.images.length && !s.buttons.length && s.headings.length <= 1 && !s.backgroundImage;
      // Judge by content, not by kind: the AI review may relabel a widget-only section.
      const widgetOnly = (s?: CapturedSection) => !!s?.widgets?.length && !s.paragraphs.length && !s.images.length && !s.buttons.length && !s.headings.length;
      if ((section.widgets?.length && orphan(section)) || (orphan(section) && widgetOnly(next))) return;
      const built = buildSection(section, schemeFor, img, collectionRef, i === 0);
      built.forEach((s) => {
        const id = `${s.type.replace(/-/g, "_")}_${order.length + 1}`;
        sections[id] = s;
        order.push(id);
      });
      if (built.length && page === home) kinds.push(section.kind);
    });
    return { sections, order };
  };

  const index = buildTemplate(home);
  if (!index.order.length) notes.push("No home sections were recognised; Dawn's default home page is used.");

  const files: Record<string, unknown> = { "templates/index.json": index };
  const pageTemplates: PageTemplate[] = [];
  for (const page of capture.pages) {
    if (page === home || ["shop", "product"].includes(page.role)) continue;
    const template = buildTemplate(page);
    if (!template.order.length) continue;
    const suffix = `hopover-${page.role}`.replace(/[^a-z0-9-]/g, "-");
    // The captured sections are the page: Shopify renders them instead of the plain body.
    files[`templates/page.${suffix}.json`] = {
      sections: { ...template.sections },
      order: template.order,
    };
    pageTemplates.push({ sourceUrl: page.url, role: page.role, suffix });
  }
  for (const w of widgetNotes) notes.push(`Not moved: ${w}. Shopify needs an app for this.`);

  // Header
  const h = home.header;
  const logoPosition =
    h.logoPosition === "center" ? (h.navPosition === "below" ? "top-center" : "middle-center") : h.navPosition === "below" ? "top-left" : "middle-left";
  const headerGroup: Record<string, any> = {
    type: "header",
    name: "t:sections.header-group.name",
    sections: {
      header: {
        type: "header",
        settings: {
          logo_position: logoPosition,
          menu: "main-menu",
          menu_type_desktop: "dropdown",
          sticky_header_type: h.sticky ? "always" : "none",
          show_line_separator: false,
          color_scheme: headerScheme,
          menu_color_scheme: headerScheme,
          enable_country_selector: false,
          enable_language_selector: false,
          margin_bottom: 0,
          padding_top: 20,
          padding_bottom: 20,
        },
      },
    },
    order: ["header"],
  };
  if (h.announcement) {
    headerGroup.sections["announcement-bar"] = {
      type: "announcement-bar",
      blocks: { announcement_1: { type: "announcement", settings: { text: h.announcement.slice(0, 200), link: "" } } },
      block_order: ["announcement_1"],
      settings: { color_scheme: announcementScheme, show_line_separator: false, show_social: false, auto_rotate: false, enable_country_selector: false, enable_language_selector: false },
    };
    headerGroup.order.unshift("announcement-bar");
  }

  // Footer
  const footerGroup = {
    type: "footer",
    name: "t:sections.footer-group.name",
    sections: {
      footer: {
        type: "footer",
        blocks: { link_list: { type: "link_list", settings: { heading: "", menu: "footer" } } },
        block_order: ["link_list"],
        settings: {
          color_scheme: footerScheme,
          newsletter_enable: home.sections.some((s) => s.hasEmailForm) || /newsletter|subscribe|sign up/i.test(home.footer.text),
          newsletter_heading: "Subscribe to our emails",
          enable_follow_on_shop: false,
          show_social: home.footer.socialLinks.length > 0,
          enable_country_selector: false,
          enable_language_selector: false,
          payment_enable: true,
          show_policy: true,
          margin_top: 0,
        },
      },
    },
    order: ["footer"],
  };

  // Global settings
  const social: Record<string, string> = {};
  for (const link of home.footer.socialLinks) {
    const key = SOCIAL_KEYS.find(([re]) => re.test(link))?.[1];
    if (key && !social[key]) social[key] = link;
  }
  const sizes = home.fonts.sizes ?? {};
  const button = home.buttonStyle;
  const settingsData = {
    current: {
      logo: img(h.logoUrl),
      logo_width: clamp(h.logoWidthPx ?? 120, 50, 300, 10),
      type_header_font: headingFont.handle,
      type_body_font: bodyFont.handle,
      heading_scale: 100,
      // Dawn body text is 16px on desktop at 100%.
      body_scale: clamp(((sizes.body ?? home.fonts.body.sizePx ?? 16) / 16) * 100, 100, 130, 5),
      page_width: clamp(home.contentWidthPx ?? 1200, 1000, 1600, 100),
      spacing_sections: 0,
      animations_reveal_on_scroll: false,
      animations_hover_elements: "none",
      buttons_radius: clamp(button?.radiusPx ?? 0, 0, 40, 2),
      buttons_border_thickness: clamp(button?.borderPx ?? 0, 0, 12),
      buttons_shadow_opacity: 0,
      inputs_radius: clamp(button?.radiusPx ?? 0, 0, 40, 2),
      variant_pills_radius: clamp(button?.radiusPx ?? 40, 0, 40, 2),
      card_color_scheme: pageScheme,
      collection_card_color_scheme: pageScheme,
      blog_card_color_scheme: pageScheme,
      card_style: "standard",
      card_text_alignment: "left",
      media_border_thickness: 0,
      sale_badge_color_scheme: badgeScheme,
      sold_out_badge_color_scheme: footerScheme,
      cart_color_scheme: pageScheme,
      color_schemes: Object.fromEntries(
        schemes.map((s) => [
          s.id,
          {
            settings: {
              background: s.background,
              background_gradient: "",
              text: s.text,
              button: s.button,
              button_label: s.buttonLabel,
              secondary_button_label: s.text,
              shadow: s.text,
            },
          },
        ]),
      ),
      ...social,
    },
  };

  if (!h.logoUrl) notes.push(`No logo image found; the store name "${h.siteTitle ?? ""}" is shown as text.`);

  return {
    theme: "dawn",
    files: {
      "config/settings_data.json": settingsData,
      ...files,
      "sections/header-group.json": headerGroup,
      "sections/footer-group.json": footerGroup,
      "assets/hopover.css": buildCss(home),
    },
    images: [...images],
    notes,
    sectionKinds: kinds,
    pageTemplates,
    homeGrid: (() => {
      const grid = home.sections.find((sec) => sec.kind === "product_grid" && sec.productUrls?.length);
      return grid ? { title: grid.headings[0] ?? "Featured", productUrls: grid.productUrls! } : undefined;
    })(),
  };
};

/** Typography details Dawn has no setting for: letter-spacing, uppercase, button and nav type. */
export const buildCss = (home: CapturedPage) => {
  const f = home.fonts;
  const rules: string[] = ["/* Hopover: details from the original site that Dawn has no setting for. */"];
  const type = (font: typeof f.heading | undefined) =>
    font
      ? [
          px(font.letterSpacing) ? `letter-spacing: ${px(font.letterSpacing).toFixed(2)}px;` : "letter-spacing: normal;",
          font.textTransform && font.textTransform !== "none" ? `text-transform: ${font.textTransform};` : "",
        ]
          .filter(Boolean)
          .join(" ")
      : "";
  rules.push(`h1, h2, h3, h4, .h0, .h1, .h2, .h3, .h4, .hxl, .hxxl { ${type(f.heading)} }`);
  if (f.body.letterSpacing) rules.push(`body, .rte, p { letter-spacing: ${px(f.body.letterSpacing).toFixed(2)}px; }`);
  if (f.button) {
    rules.push(
      `.button, .shopify-challenge__button, .customer button, button.shopify-payment-button__button--unbranded { ${type(f.button)}${f.button.sizePx ? ` font-size: ${Math.round(f.button.sizePx)}px;` : ""} }`,
    );
  }
  const button = home.buttonStyle;
  if (button?.paddingY && button.paddingX) {
    rules.push(`.button:not(.button--tertiary) { padding: ${Math.round(button.paddingY)}px ${Math.round(button.paddingX)}px; min-height: auto; }`);
  }
  if (f.nav) {
    rules.push(
      `.header__menu-item, .header__menu-item span, .menu-drawer__menu-item { ${type(f.nav)}${f.nav.sizePx ? ` font-size: ${Math.round(f.nav.sizePx)}px;` : ""} }`,
    );
  }
  return rules.join("\n") + "\n";
};

const block = (type: string, settings: Record<string, unknown>): Block => ({ type, settings });

const withBlocks = (type: string, settings: Record<string, unknown>, blocks: [string, Block][]): Section => ({
  type,
  settings,
  blocks: Object.fromEntries(blocks),
  block_order: blocks.map(([id]) => id),
});

type SchemeFor = (background: string | undefined, text?: string, overImage?: boolean) => string;

/** Rich text: heading, body and up to two buttons. Text settings always explicit. */
const richText = (section: CapturedSection, scheme: string, opts: { heading?: string; paragraphs?: string[]; buttons?: CapturedSection["buttons"] } = {}): Section | null => {
  const heading = opts.heading ?? section.headings[0];
  const texts = opts.paragraphs ?? [...section.headings.slice(1, 3), ...section.paragraphs].slice(0, 4);
  const buttons = opts.buttons ?? section.buttons;
  if (!heading && !texts.length && !buttons.length) return null;
  const centred = section.textAlign === "center";
  const blocks: [string, Block][] = [];
  if (heading) blocks.push(["heading", block("heading", { heading, heading_size: headingSize(section.headingSizePx, "h1") })]);
  if (texts.length) blocks.push(["text", block("text", { text: para(texts) })]);
  if (buttons.length) {
    blocks.push([
      "button",
      block("button", {
        button_label: buttons[0].label,
        button_link: buttons[0].href,
        button_style_secondary: false,
        button_label_2: buttons[1]?.label ?? "",
        button_link_2: buttons[1]?.href ?? "",
        button_style_secondary_2: true,
      }),
    ]);
  }
  return withBlocks(
    "rich-text",
    { desktop_content_position: "center", content_alignment: centred ? "center" : "left", color_scheme: scheme, full_width: true, padding_top: 40, padding_bottom: 40 },
    blocks,
  );
};

const multicolumn = (
  title: string,
  columns: { image?: string; title?: string; text?: string; link_label?: string; link?: string }[],
  scheme: string,
  centred: boolean,
  img: ImgRef,
  headingPx?: number,
  perRow?: number,
): Section =>
  withBlocks(
    "multicolumn",
    {
      title,
      heading_size: headingSize(headingPx, "h1"),
      image_width: "full",
      image_ratio: "adapt",
      button_label: "",
      button_link: "",
      columns_desktop: clamp(perRow ?? columns.length, 1, 6),
      column_alignment: centred ? "center" : "left",
      background_style: "none",
      color_scheme: scheme,
      columns_mobile: "1",
      swipe_on_mobile: false,
      padding_top: 36,
      padding_bottom: 36,
    },
    columns.map((col, i): [string, Block] => [
      `column_${i + 1}`,
      block("column", {
        image: img(col.image),
        title: col.title ?? "",
        text: col.text ? para([col.text]) : "",
        link_label: col.link_label ?? "",
        link: col.link ?? "",
      }),
    ]),
  );

/** One captured section → one or more Dawn sections. */
export const buildSection = (section: CapturedSection, schemeFor: SchemeFor, img: ImgRef, collectionRef: string, isFirst = false): Section[] => {
  const centred = section.textAlign === "center";
  const scheme = schemeFor(section.background, section.textColor);
  const out: (Section | null)[] = [];

  switch (section.kind) {
    case "image_banner": {
      const image = section.backgroundImage ?? section.images[0]?.url;
      if (!image) {
        out.push(richText(section, scheme));
        break;
      }
      const [heading, ...rest] = section.headings;
      const blocks: [string, Block][] = [];
      if (heading) blocks.push(["heading", block("heading", { heading, heading_size: headingSize(section.headingSizePx, "h0") })]);
      // Dawn allows one text block here: the subheading if there is one, else the first paragraph.
      const sub = rest[0] ?? section.paragraphs[0];
      if (sub) blocks.push(["text", block("text", { text: sub, text_style: rest[0] ? "subtitle" : "body" })]);
      if (section.buttons[0]) {
        blocks.push([
          "buttons",
          block("buttons", {
            button_label_1: section.buttons[0].label,
            button_link_1: section.buttons[0].href,
            button_style_secondary_1: false,
            button_label_2: section.buttons[1]?.label ?? "",
            button_link_2: section.buttons[1]?.href ?? "",
            button_style_secondary_2: true,
          }),
        ]);
      }
      // Dawn heights at desktop: small ≈ 420px, medium ≈ 560px, large ≈ 720px.
      const height = section.height < 490 ? "small" : section.height < 640 ? "medium" : "large";
      const hasText = blocks.length > 0;
      out.push(
        withBlocks(
          "image-banner",
          {
            image: img(image),
            image_overlay_opacity: hasText ? 10 : 0,
            image_height: height,
            image_behavior: "none",
            desktop_content_position: centred || isFirst ? "middle-center" : "middle-left",
            desktop_content_alignment: centred || isFirst ? "center" : "left",
            mobile_content_alignment: "center",
            show_text_box: false,
            show_text_below: false,
            stack_images_on_mobile: true,
            color_scheme: schemeFor(section.background, section.textColor ?? "#ffffff", true),
          },
          blocks,
        ),
      );
      break;
    }
    case "image_with_text": {
      const image = section.images[0];
      const blocks: [string, Block][] = [];
      if (section.headings[0]) blocks.push(["heading", block("heading", { heading: section.headings[0], heading_size: headingSize(section.headingSizePx, "h1") })]);
      const texts = [...section.headings.slice(1), ...section.paragraphs].slice(0, 4);
      if (texts.length) blocks.push(["text", block("text", { text: para(texts), text_style: "body" })]);
      if (section.buttons[0]) blocks.push(["button", block("button", { button_label: section.buttons[0].label, button_link: section.buttons[0].href, button_style_secondary: false })]);
      const ratio = image?.widthRatio ?? 0.5;
      out.push(
        withBlocks(
          "image-with-text",
          {
            image: img(image?.url),
            height: "adapt",
            desktop_image_width: ratio > 0.55 ? "large" : ratio < 0.4 ? "small" : "medium",
            layout: (image?.leftRatio ?? 0.25) <= 0.5 ? "image_first" : "text_first",
            content_layout: section.overlap ? "overlap" : "no-overlap",
            desktop_content_position: "middle",
            desktop_content_alignment: centred ? "center" : "left",
            mobile_content_alignment: centred ? "center" : "left",
            // Collage layouts put the text on a card: the card keeps its own colours.
            color_scheme: section.overlap ? schemeFor(section.textBackground, section.textColor) : scheme,
            section_color_scheme: schemeFor(section.background),
            padding_top: 36,
            padding_bottom: 36,
          },
          blocks,
        ),
      );
      break;
    }
    case "multicolumn":
    case "gallery": {
      const items = section.columnItems?.filter((col) => col.image) ?? [];
      if (items.length >= 2) {
        // Real columns: each keeps its own heading, text and button.
        const inColumns = new Set(items.flatMap((col) => [col.heading, col.text, col.button?.label].filter(Boolean) as string[]));
        const outerHeading = section.headings.find((t) => !inColumns.has(t));
        const outerTexts = section.paragraphs.filter((t) => ![...inColumns].some((c) => c.includes(t)));
        if (outerTexts.length) out.push(richText(section, scheme, { heading: outerHeading, paragraphs: outerTexts, buttons: [] }));
        out.push(
          multicolumn(
            outerTexts.length ? "" : outerHeading ?? "",
            items.slice(0, 6).map((col) => ({ image: col.image, title: col.heading, text: col.text, link_label: col.button?.label, link: col.button?.href })),
            scheme,
            centred,
            img,
            section.headingSizePx,
          ),
        );
        break;
      }
      // A gallery/slideshow with copy around it: images as columns, then the copy and button below.
      // Portfolios and image grids keep more pictures; a single row keeps its width.
      const perRow = clamp(section.columns, 2, 4);
      const pictures = section.images.slice(0, section.images.length > perRow ? Math.min(12, Math.floor(section.images.length / perRow) * perRow || perRow) : perRow).map((p) => ({ image: p.url }));
      if (section.textFirst) {
        // Copy (heading, text, button) above a row of pictures.
        out.push(richText(section, scheme));
        out.push(multicolumn("", pictures, scheme, centred, img, undefined, perRow));
        break;
      }
      out.push(multicolumn(section.headings[0] ?? "", pictures, scheme, centred, img, section.headingSizePx, perRow));
      const leftover = [...section.headings.slice(1), ...section.paragraphs].slice(0, 4);
      if (leftover.length || section.buttons.length) out.push(richText(section, scheme, { heading: "", paragraphs: leftover }));
      break;
    }
    case "product_grid": {
      const count = section.productCount ?? 4;
      out.push({
        type: "featured-collection",
        settings: {
          title: section.headings[0] ?? "",
          heading_size: headingSize(section.headingSizePx, "h1"),
          description: "",
          show_description: false,
          collection: collectionRef,
          products_to_show: clamp(count, 2, 12),
          columns_desktop: clamp(Math.min(count, 4), 1, 5),
          show_view_all: false,
          enable_desktop_slider: false,
          full_width: false,
          color_scheme: scheme,
          image_ratio: "adapt",
          show_secondary_image: false,
          quick_add: "none",
          columns_mobile: "2",
          padding_top: 36,
          padding_bottom: 36,
        },
      });
      break;
    }
    case "newsletter":
      out.push(
        withBlocks("newsletter", { color_scheme: scheme, full_width: true, padding_top: 40, padding_bottom: 52 }, [
          ["heading", block("heading", { heading: section.headings[0] ?? "Subscribe", heading_size: headingSize(section.headingSizePx, "h1") })],
          ["paragraph", block("paragraph", { text: para(section.paragraphs.slice(0, 1)) })],
          ["email_form", block("email_form", {})],
        ]),
      );
      break;
    case "faq":
      out.push(
        withBlocks(
          "collapsible-content",
          { caption: "", heading: section.headings[0] ?? "", heading_size: headingSize(section.headingSizePx, "h1"), heading_alignment: centred ? "center" : "left", color_scheme: scheme, layout: "none" },
          section.headings.slice(1, 9).map((q, i): [string, Block] => [
            `row_${i + 1}`,
            block("collapsible_row", { heading: q, row_content: para(section.paragraphs[i] ? [section.paragraphs[i]] : []) }),
          ]),
        ),
      );
      break;
    case "spacer":
      break;
    case "video":
    case "rich_text":
    default:
      out.push(richText(section, scheme));
  }
  return out.filter((s): s is Section => !!s);
};
