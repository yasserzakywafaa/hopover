import { CapturedPage, SectionKind } from "./types";

import { chat } from "../../ai/openRouter";

const KINDS: SectionKind[] = ["image_banner", "image_with_text", "multicolumn", "gallery", "product_grid", "newsletter", "faq", "video", "rich_text", "spacer"];

export interface AiReview {
  corrections: { index: number; kind: SectionKind }[];
  notes: string[];
  costUsd: number;
}

/**
 * Judgment call (brief §0: AI only where judgment is needed): looks at the
 * home page screenshot and the plain-code section mapping, and corrects
 * section types. It can only choose from the allowed kinds.
 */
export const reviewSections = async (page: CapturedPage, screenshotJpeg: Buffer): Promise<AiReview> => {
  const summary = page.sections.map((s) => ({
    index: s.index,
    kind: s.kind,
    top: s.top,
    height: s.height,
    heading: s.headings[0]?.slice(0, 80),
    words: [...s.headings, ...s.paragraphs].join(" ").split(/\s+/).filter(Boolean).length,
    images: s.images.length,
    backgroundImage: Boolean(s.backgroundImage),
    buttons: s.buttons.length,
    productLinks: s.productLinks,
    emailForm: s.hasEmailForm,
  }));

  const result = await chat([
    {
      role: "system",
      content:
        "You map sections of a Squarespace home page to Shopify Dawn theme sections. Answer with JSON only: " +
        `{"corrections":[{"index":number,"kind":one of ${JSON.stringify(KINDS)}}],"notes":[string]}. ` +
        "Only list sections whose kind is wrong. Notes: at most 3 short design observations a theme builder would need (e.g. full-bleed hero, centred text, dark footer).",
    },
    {
      role: "user",
      content: [
        { type: "text", text: `Sections detected by code (top/height in px on a 1440px-wide render):\n${JSON.stringify(summary)}` },
        { type: "image_url", image_url: { url: `data:image/jpeg;base64,${screenshotJpeg.toString("base64")}` } },
      ],
    },
  ]);

  let parsed: any = {};
  try {
    parsed = JSON.parse(result.content.replace(/^```(json)?|```$/g, "").trim());
  } catch {
    parsed = {};
  }
  const valid = new Set(page.sections.map((s) => s.index));
  return {
    corrections: (Array.isArray(parsed.corrections) ? parsed.corrections : []).filter(
      (c: any) => valid.has(c?.index) && KINDS.includes(c?.kind),
    ),
    notes: (Array.isArray(parsed.notes) ? parsed.notes : []).filter((n: unknown) => typeof n === "string").slice(0, 3),
    costUsd: result.costUsd,
  };
};
