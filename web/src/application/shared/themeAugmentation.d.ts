import "@mui/material/styles";
import "@mui/material/Typography";
import "@mui/material/Button";

import type { CSSProperties } from "react";

// Swissli palette (Hopover uses the same brand system) and typography additions (see themes.ts).
declare module "@mui/material/styles" {
  interface Palette {
    ink: Palette["primary"];
    paper: Palette["primary"];
    stone: Palette["primary"];
    /** Paper in the dark scheme, Ink in the light one (default button colour). */
    foreground: Palette["primary"];
    line: string;
    muted: string;
  }
  interface PaletteOptions {
    ink?: PaletteOptions["primary"];
    paper?: PaletteOptions["primary"];
    stone?: PaletteOptions["primary"];
    foreground?: PaletteOptions["primary"];
    line?: string;
    muted?: string;
  }
  interface TypographyVariants {
    label: CSSProperties;
    display: CSSProperties;
    lede: CSSProperties;
    wordmark: CSSProperties;
  }
  interface TypographyVariantsOptions {
    label?: CSSProperties;
    display?: CSSProperties;
    lede?: CSSProperties;
    wordmark?: CSSProperties;
  }
}

declare module "@mui/material/Typography" {
  interface TypographyPropsVariantOverrides {
    label: true;
    display: true;
    lede: true;
    wordmark: true;
  }
}

declare module "@mui/material/Button" {
  interface ButtonPropsColorOverrides {
    ink: true;
    paper: true;
    foreground: true;
  }
}
