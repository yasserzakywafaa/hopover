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
  images: { url: string; alt?: string; widthRatio: number }[];
  hasEmailForm: boolean;
  hasAccordion: boolean;
  productLinks: number;
  hasVideo: boolean;
  textAlign: string;
  columns: number;
  kind: SectionKind;
}

export interface CapturedPage {
  role: string;
  url: string;
  title: string;
  colors: CapturedColors;
  fonts: { heading: CapturedFont; body: CapturedFont; nav?: CapturedFont; button?: CapturedFont };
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
