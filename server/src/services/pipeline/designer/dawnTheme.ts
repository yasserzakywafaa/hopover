import { CapturedSection, DesignCapture, SectionKind } from "./types";
import { FontChoice, toShopifyFont } from "./fonts";
import { readableOn, sameColor, toHex } from "./colors";

/**
 * Builds a Dawn (Online Store 2.0) theme configuration from the capture
 * (brief §5: start from a free theme, produce settings_data.json + template
 * JSON). Images are referenced as `hopover-image:<source url>`; the Mover
 * uploads them (fileCreate) and swaps in `shopify://shop_images/...`.
 * Collections are `hopover-collection:<handle>`.
 *
 * Setting ids follow Dawn 15.x. The Mover validates against the theme on
 * upload (theme check) before publishing.
 */
export const IMAGE_REF = "hopover-image:";
export const COLLECTION_REF = "hopover-collection:";

export interface ThemeFiles {
  theme: "dawn";
  files: Record<string, unknown>;
  images: string[];
  notes: string[];
  sectionKinds: SectionKind[];
}

interface Scheme {
  id: string;
  background: string;
  text: string;
  button: string;
  buttonLabel: string;
}

const html = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const para = (texts: string[]) => texts.map((t) => `<p>${html(t)}</p>`).join("");

const SOCIAL_KEYS: [RegExp, string][] = [
  [/instagram\./, "social_instagram_link"],
  [/facebook\./, "social_facebook_link"],
  [/pinterest\./, "social_pinterest_link"],
  [/tiktok\./, "social_tiktok_link"],
  [/(twitter|x)\.com/, "social_twitter_link"],
  [/youtube\./, "social_youtube_link"],
];

export const buildDawnTheme = (capture: DesignCapture, mainCollectionHandle?: string): ThemeFiles => {
  const home = capture.pages.find((p) => p.role === "home") ?? capture.pages[0];
  const notes: string[] = [];
  const images = new Set<string>();
  const img = (url?: string) => {
    if (!url) return "";
    images.add(url);
    return `${IMAGE_REF}${url}`;
  };

  // Colour schemes: page, header, footer, then one per distinct section background.
  const c = home.colors;
  const pageBg = toHex(c.background);
  const accent = toHex(c.buttonBackground, toHex(c.heading, "#121212"));
  const schemes: Scheme[] = [];
  const schemeFor = (background: string, text?: string): string => {
    const bg = toHex(background, pageBg);
    const found = schemes.find((s) => sameColor(s.background, bg));
    if (found) return found.id;
    if (schemes.length >= 8) return "scheme-1";
    const id = `scheme-${schemes.length + 1}`;
    const buttonBg = sameColor(accent, bg) ? readableOn(bg) : accent;
    schemes.push({
      id,
      background: bg,
      text: readableOn(bg, text ? toHex(text) : toHex(c.text)),
      button: buttonBg,
      buttonLabel: readableOn(buttonBg, c.buttonText ? toHex(c.buttonText) : undefined),
    });
    return id;
  };
  schemeFor(c.background, c.text);
  const headerScheme = schemeFor(c.headerBackground, c.headerText);
  const footerScheme = schemeFor(c.footerBackground, c.footerText);

  // Fonts
  const headingFont: FontChoice = toShopifyFont(home.fonts.heading.family, home.fonts.heading.weight, "heading");
  const bodyFont: FontChoice = toShopifyFont(home.fonts.body.family, home.fonts.body.weight, "body");
  const fontsToReport = headingFont.sourceFamily === bodyFont.sourceFamily ? [headingFont] : [headingFont, bodyFont];
  for (const f of fontsToReport) {
    if (f.swapped && f.sourceFamily) notes.push(`Font "${f.sourceFamily}" is not in Shopify's library${home.usesAdobeFonts && /-/.test(f.sourceFamily) ? " (Adobe Fonts)" : ""}: using ${f.handle.replace(/_n\d$/, "")}.`);
  }

  // Home template
  const sections: Record<string, unknown> = {};
  const order: string[] = [];
  const kinds: SectionKind[] = [];
  home.sections.forEach((section) => {
    const built = buildSection(section, schemeFor(section.background), img, mainCollectionHandle);
    if (!built) return;
    const id = `${built.type.replace(/-/g, "_")}_${order.length + 1}`;
    sections[id] = built;
    order.push(id);
    kinds.push(section.kind);
  });
  if (!order.length) notes.push("No home sections were recognised; Dawn's default home page is used.");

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
      settings: { color_scheme: headerScheme, show_line_separator: false },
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
          newsletter_enable: home.sections.some((s) => s.hasEmailForm),
          show_social: home.footer.socialLinks.length > 0,
          enable_follow_on_shop: false,
          payment_enable: true,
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
  const settingsData = {
    current: {
      logo: img(h.logoUrl),
      logo_width: Math.min(300, Math.max(50, h.logoWidthPx ?? 120)),
      type_header_font: headingFont.handle,
      type_body_font: bodyFont.handle,
      heading_scale: 100,
      body_scale: 100,
      buttons_radius: 0,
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
      "templates/index.json": { sections, order },
      "sections/header-group.json": headerGroup,
      "sections/footer-group.json": footerGroup,
    },
    images: [...images],
    notes,
    sectionKinds: kinds,
  };
};

type ImgRef = (url?: string) => string;

const block = (type: string, settings: Record<string, unknown>) => ({ type, settings });

const withBlocks = (type: string, settings: Record<string, unknown>, blocks: [string, ReturnType<typeof block>][]) => ({
  type,
  settings,
  blocks: Object.fromEntries(blocks),
  block_order: blocks.map(([id]) => id),
});

const textBlocks = (section: CapturedSection, buttonType = "buttons") => {
  const blocks: [string, ReturnType<typeof block>][] = [];
  if (section.headings[0]) blocks.push(["heading", block("heading", { heading: section.headings[0], heading_size: "h1" })]);
  const texts = section.paragraphs.slice(0, 3);
  if (texts.length) blocks.push(["text", block("text", { text: para(texts) })]);
  const button = section.buttons[0];
  if (button) {
    blocks.push(
      buttonType === "buttons"
        ? ["buttons", block("buttons", { button_label_1: button.label, button_link_1: button.href, button_style_secondary_1: false })]
        : ["button", block("button", { button_label: button.label, button_link: button.href })],
    );
  }
  return blocks;
};

const buildSection = (section: CapturedSection, colorScheme: string, img: ImgRef, collection?: string) => {
  const centred = section.textAlign === "center";
  switch (section.kind) {
    case "image_banner":
      return withBlocks(
        "image-banner",
        {
          image: img(section.backgroundImage ?? section.images[0]?.url),
          image_overlay_opacity: section.headings.length ? 20 : 0,
          image_height: section.height > 650 ? "large" : section.height > 420 ? "medium" : "small",
          desktop_content_position: centred ? "middle-center" : "middle-left",
          show_text_box: false,
          desktop_content_alignment: centred ? "center" : "left",
          color_scheme: colorScheme,
          stack_images_on_mobile: true,
        },
        textBlocks(section),
      );
    case "image_with_text":
      return withBlocks(
        "image-with-text",
        { image: img(section.images[0]?.url), layout: "image_first", desktop_content_position: "middle", color_scheme: colorScheme, section_color_scheme: colorScheme },
        textBlocks(section, "button"),
      );
    case "multicolumn":
    case "gallery": {
      const columns = section.images.slice(0, 8).map((image, i): [string, ReturnType<typeof block>] => [
        `column_${i + 1}`,
        block("column", {
          image: img(image.url),
          title: section.kind === "multicolumn" ? section.headings[i + 1] ?? "" : "",
          text: section.kind === "multicolumn" && section.paragraphs[i] ? para([section.paragraphs[i]]) : "",
        }),
      ]);
      return withBlocks(
        "multicolumn",
        {
          title: section.headings[0] ?? "",
          image_width: "full",
          image_ratio: "adapt",
          columns_desktop: Math.min(4, Math.max(2, section.columns)),
          column_alignment: centred ? "center" : "left",
          background_style: "none",
          color_scheme: colorScheme,
        },
        columns,
      );
    }
    case "product_grid":
      return {
        type: "featured-collection",
        settings: {
          title: section.headings[0] ?? "",
          collection: collection ? `${COLLECTION_REF}${collection}` : "",
          products_to_show: 8,
          columns_desktop: 4,
          show_view_all: true,
          color_scheme: colorScheme,
        },
      };
    case "newsletter":
      return withBlocks("newsletter", { color_scheme: colorScheme, full_width: true }, [
        ["heading", block("heading", { heading: section.headings[0] ?? "Subscribe", heading_size: "h1" })],
        ["paragraph", block("paragraph", { text: para(section.paragraphs.slice(0, 1)) })],
        ["email_form", block("email_form", {})],
      ]);
    case "faq":
      return withBlocks(
        "collapsible-content",
        { heading: section.headings[0] ?? "", heading_alignment: centred ? "center" : "left", color_scheme: colorScheme, layout: "none" },
        section.headings.slice(1, 9).map((q, i): [string, ReturnType<typeof block>] => [
          `row_${i + 1}`,
          block("collapsible_row", { heading: q, row_content: para(section.paragraphs[i] ? [section.paragraphs[i]] : []) }),
        ]),
      );
    case "spacer":
      return null;
    case "video":
    case "rich_text":
    default:
      if (!section.headings.length && !section.paragraphs.length) return null;
      return withBlocks("rich-text", { desktop_content_position: centred ? "center" : "left", content_alignment: centred ? "center" : "left", color_scheme: colorScheme, full_width: true }, textBlocks(section, "button"));
  }
};
