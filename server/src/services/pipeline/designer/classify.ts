import { CapturedSection, SectionKind } from "./types";

/**
 * Plain-code mapping of a rendered Squarespace section to the closest Dawn
 * section (brief §5 Design). The AI pass may correct these, never invent new ones.
 */
export const classifySection = (section: CapturedSection, isFirst: boolean): SectionKind => {
  const words = [...section.headings, ...section.paragraphs].join(" ").split(/\s+/).filter(Boolean).length;
  const images = section.images.length;

  if (section.hasEmailForm && words < 120) return "newsletter";
  if (section.hasAccordion) return "faq";
  if (section.productLinks >= 2) return "product_grid";
  // A background video/slideshow with text over it is a banner (its poster/first image), not a video section.
  if (section.hasBackgroundMedia && section.backgroundImage && (section.headings.length || section.buttons.length || isFirst)) return "image_banner";
  if (section.hasVideo && images <= 1) return "video";
  if ((section.backgroundImage || section.hasBackgroundMedia) && (section.headings.length || section.buttons.length || isFirst)) return "image_banner";
  if (images >= 4 && words < 40) return "gallery";
  // A row of narrow images (with or without copy around it) reads as columns, not one image beside text.
  if (images >= 3 && section.columns >= 3 && section.images.every((i) => i.widthRatio < 0.45)) return section.columnItems?.some((c) => c.text || c.heading) ? "multicolumn" : "gallery";
  if (images >= 2 && section.columns >= 2) return "multicolumn";
  if (images >= 1 && words > 0 && (images === 1 || section.columns < 2)) return "image_with_text";
  if (images === 1 && words === 0) return section.images[0].widthRatio > 0.8 ? "image_banner" : "gallery";
  if (words === 0 && images === 0) return "spacer";
  return "rich_text";
};
