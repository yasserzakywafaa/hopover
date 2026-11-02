/** What the Designer reads from a rendered page (desktop). */
export interface CapturedColors {
  background: string;
  text: string;
  heading: string;
  link: string;
  buttonBackground?: string;
  buttonText?: string;
  headerBackground: string;
  headerText: string;
  footerBackground: string;
  footerText: string;
}

export interface CapturedFont {
  family: string; // first family in the stack, unquoted
  weight: number;
  letterSpacing?: string;
  textTransform?: string;
  sizePx?: number;
}

export interface CapturedHeader {
  logoUrl?: string;
  logoWidthPx?: number;
  siteTitle?: string;
  logoPosition: "left" | "center";
  navPosition: "right" | "center" | "below" | "hidden";
  sticky: boolean;
  heightPx: number;
  announcement?: string;
}

export type SectionKind =
  | "image_banner"
  | "image_with_text"
  | "multicolumn"
  | "gallery"
  | "product_grid"
  | "newsletter"
  | "faq"
  | "video"
  | "rich_text"
  | "spacer";

export interface CapturedSection {
  index: number;
  top: number;
  height: number;
  background: string;
  backgroundImage?: string;
  /** Background image/video/slideshow layer behind the content. */
  hasBackgroundMedia?: boolean;
  headings: string[];
  paragraphs: string[];
  buttons: { label: string; href: string }[];
  images: { url: string; alt?: string; widthRatio: number; /** Image centre across the section, 0 = left edge, 1 = right. */ leftRatio?: number }[];
  /** h1/h2/h3 level of each heading, in order. */
  headingLevels?: number[];
  headingSizePx?: number;
  /** Side-by-side columns, each with its own image, heading, text and button. */
  columnItems?: { image?: string; heading?: string; text?: string; button?: { label: string; href: string } }[];
  /** Third-party blocks found (calendar, scheduling, embed, map, form, events…); their text is excluded. */
  widgets?: string[];
  /** Links of the product cards shown (product grids), in order. */
  productUrls?: string[];
  /** Product cards shown (product grids). */
  productCount?: number;
  hasEmailForm: boolean;
  hasAccordion: boolean;
  productLinks: number;
  hasVideo: boolean;
  textAlign: string;
  /** Colour of the section's first text (headings/paragraphs). */
  textColor?: string;
  /** Background right behind that text (a card in collage layouts). */
  textBackground?: string;
  /** The copy sits above the images (else below or beside). */
  textFirst?: boolean;
  /** Image and text overlap (Squarespace collage/poster image blocks). */
  overlap?: boolean;
  columns: number;
  kind: SectionKind;
}

export interface CapturedPage {
  role: string;
  url: string;
  title: string;
  colors: CapturedColors;
  fonts: {
    heading: CapturedFont;
    body: CapturedFont;
    nav?: CapturedFont;
    button?: CapturedFont;
    sizes?: { h1?: number; h2?: number; h3?: number; body?: number };
  };
  buttonStyle?: { radiusPx: number; borderPx: number; paddingY?: number; paddingX?: number; sizePx?: number };
  announcementColors?: { background: string; text: string };
  contentWidthPx?: number;
  header: CapturedHeader;
  footer: { text: string; links: { label: string; href: string }[]; socialLinks: string[] };
  sections: CapturedSection[];
  usesAdobeFonts: boolean;
  screenshots: { desktop: string; mobile: string };
}

export interface DesignCapture {
  sourceUrl: string;
  capturedAt: string;
  pages: CapturedPage[];
}
