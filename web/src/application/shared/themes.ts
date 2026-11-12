import { PaletteMode, alpha, createTheme } from "@mui/material/styles";
import type { Components, Theme } from "@mui/material/styles";

/**
 * Hopover is a Swissli product, so it uses the Swissli brand system
 * (swissli-website/src/lib/application/shared/themes.ts): Swiss red is the
 * only accent, Ink and Paper surfaces, 1px hairlines and square corners.
 */
export const white = "#FFFFFF";
export const black = "#000000";

export const red = "#E3141B";
/** Red for small text: brand red fails WCAG AA on Ink, so dark mode lifts it. */
const redTextDark = "#FF4D52";
export const ink = "#121212";
export const paper = "#FAFAF8";
export const stone = "#6A6A66";

export const inkDeep = "#0C0C0C";
const inkPanel = "#161615";
export const inkRaised = "#181817";
const inkHover = "#1C1C1B";

export const line = "#3B3B39";
export const muted = "#93938E";
const text = alpha(paper, 0.64);

export const stoneLight = "#C9C9C4";
export const paperBody = "#3D3D3B";
export const paperLine = "#D9D9D4";
const paperSunken = "#F1F1EC";
const paperRaised = "#ECECE7";
const paperHover = "#E8E8E3";

export const easeOut = "cubic-bezier(0.19, 1, 0.22, 1)";

/** Kept for existing imports: the brand accent. */
export const primaryColor = red;
export const primaryColorOpaqueTen = alpha(red, 0.1);
export const defaultBackDropFilterBlur = "blur(12px)";

export const fontFamily =
  '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
export const fontMono =
  '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

/** Hairline grid: a frame inset from the viewport and a centre column bounded by rules. */
export const gridColumns =
  "minmax(var(--gutter-min), 1fr) minmax(0, var(--col)) minmax(var(--gutter-min), 1fr)";

export const buttonStyle = {
  borderRadius: 0,
  border: "1px solid var(--line)",
  boxShadow: "none",
};

const buildGlobalStyles = (mode: "light" | "dark") => {
  const isDark = mode === "dark";
  const surface = isDark ? ink : paper;
  const body = isDark ? text : paperBody;
  const strong = isDark ? paper : ink;

  return `
:root {
  --frame: 16px;
  --col: 1016px;
  --gutter-min: 32px;
  --pad: 40px;
  --pad-cell: 32px;
  --header-h: 64px;
  --red: ${red};
  --red-text: ${isDark ? redTextDark : red};
  --line: ${isDark ? line : paperLine};
  --surface: ${surface};
  --surface-panel: ${isDark ? inkPanel : paperSunken};
  --surface-raised: ${isDark ? inkRaised : paperRaised};
  --surface-hover: ${isDark ? inkHover : paperHover};
  --tagline: ${isDark ? alpha(paper, 0.72) : alpha(ink, 0.64)};
  --block-bg: ${isDark ? paper : ink};
  --block-fg: ${isDark ? ink : paper};
  --block-body: ${isDark ? paperBody : stoneLight};
}

@media (max-width: 991px) {
  :root { --pad: 32px; --pad-cell: 24px; --gutter-min: 20px; }
}

@media (max-width: 767px) {
  :root { --frame: 8px; --gutter-min: 0px; --pad: 22px; --pad-cell: 22px; --header-h: 56px; }
}

html {
  text-rendering: optimizeLegibility;
  scrollbar-gutter: stable;
  background: ${surface};
  scroll-padding-top: calc(var(--header-h) + 24px);
}

@media (prefers-reduced-motion: no-preference) {
  html { scroll-behavior: smooth; }
}

body {
  color: ${body};
  background: ${surface};
  font-family: ${fontFamily};
  font-size: 16px;
  line-height: 1.6;
}

a { color: inherit; text-decoration: none; }
img, svg, video { display: block; max-width: 100%; }
p { text-wrap: pretty; }
strong, b { color: ${strong}; font-weight: 500; }

::selection { background: ${strong}; color: ${surface}; }
:focus-visible { outline: 2px solid ${red}; outline-offset: 2px; }
.MuiMenuItem-root:focus-visible { outline: none; }

.Toastify__toast {
  border-radius: 0 !important;
  background: ${paper} !important;
  color: ${ink} !important;
  font-family: ${fontFamily} !important;
  font-size: 15px;
}
.Toastify__progress-bar { background: ${red} !important; }
`;
};

const buildTypography = (mode: "light" | "dark") => {
  const heading = mode === "dark" ? paper : ink;

  return {
    fontFamily,
    fontWeightLight: 300,
    fontWeightRegular: 400,
    fontWeightMedium: 500,
    fontWeightBold: 700,
    h1: {
      fontSize: "clamp(36px, 5vw, 60px)",
      fontWeight: 600,
      lineHeight: 1.02,
      letterSpacing: "-0.04em",
      color: heading,
      textWrap: "balance" as const,
    },
    h2: {
      fontSize: "clamp(24px, 2.6vw, 32px)",
      fontWeight: 500,
      lineHeight: 1.2,
      letterSpacing: "-0.02em",
      color: heading,
      textWrap: "balance" as const,
    },
    h3: {
      fontSize: 20,
      fontWeight: 500,
      lineHeight: 1.3,
      letterSpacing: "-0.01em",
      color: heading,
    },
    h4: { fontSize: 18, fontWeight: 500, lineHeight: 1.35, color: heading },
    h5: { fontSize: 16, fontWeight: 500, lineHeight: 1.4, color: heading },
    h6: { fontSize: 15, fontWeight: 500, lineHeight: 1.4, color: heading },
    display: {
      fontFamily,
      fontSize: "clamp(30px, 3.6vw, 44px)",
      fontWeight: 700,
      lineHeight: 1.04,
      letterSpacing: "-0.035em",
    },
    lede: {
      fontFamily,
      fontSize: "clamp(20px, 2.4vw, 28px)",
      fontWeight: 500,
      lineHeight: 1.25,
      letterSpacing: "-0.02em",
      color: heading,
    },
    wordmark: {
      fontFamily,
      fontSize: "clamp(34px, 5.2vw, 64px)",
      fontWeight: 700,
      lineHeight: 0.98,
      letterSpacing: "-0.045em",
      color: heading,
    },
    label: {
      fontFamily: fontMono,
      fontSize: 12,
      fontWeight: 400,
      lineHeight: 1.4,
      letterSpacing: "0.08em",
      textTransform: "uppercase" as const,
      color: mode === "dark" ? muted : stone,
    },
    body1: { fontSize: 16, lineHeight: 1.65 },
    body2: { fontSize: 14.5, lineHeight: 1.6 },
    button: {
      fontSize: 15,
      fontWeight: 500,
      lineHeight: 1.3,
      textTransform: "none" as const,
    },
  };
};

const buildComponents = (mode: "light" | "dark"): Components<Theme> => {
  const isDark = mode === "dark";
  const hairline = isDark ? line : paperLine;
  const surface = isDark ? ink : paper;
  const foreground = isDark ? paper : ink;
  const labelColor = isDark ? muted : stone;

  return {
    MuiCssBaseline: { styleOverrides: buildGlobalStyles(mode) },
    MuiTypography: {
      defaultProps: {
        variantMapping: {
          display: "h1",
          lede: "p",
          wordmark: "p",
          label: "span",
        },
      },
    },
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiLink: {
      defaultProps: { underline: "none", color: "inherit" },
      styleOverrides: {
        root: {
          transition: "color 0.2s, text-decoration-color 0.2s",
          textUnderlineOffset: 3,
        },
        underlineAlways: {
          textDecorationColor: stone,
          "&:hover": { textDecorationColor: red },
        },
      },
    },
    MuiButton: {
      defaultProps: {
        variant: "contained",
        color: isDark ? "paper" : "ink",
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          gap: 8,
          padding: "9px 16px",
          borderRadius: 0,
          whiteSpace: "nowrap",
          transition: `transform 0.3s ${easeOut}, background-color 0.2s, border-color 0.2s`,
          "&:hover": { transform: "translateY(-5%)" },
          "& .MuiSvgIcon-root": { fontSize: 15 },
          "&.Mui-disabled": { opacity: 0.6 },
          variants: [
            {
              props: { variant: "contained", color: "paper" },
              style: {
                "&:hover": { backgroundColor: alpha(paper, 0.9) },
                "&.Mui-disabled": { backgroundColor: paper, color: ink },
              },
            },
            {
              props: { variant: "contained", color: "primary" },
              style: {
                "&.Mui-disabled": { backgroundColor: red, color: paper },
              },
            },
          ],
        },
        outlined: {
          padding: "8px 15px",
          borderColor: stone,
          color: foreground,
          "&:hover": {
            borderColor: foreground,
            backgroundColor: alpha(foreground, 0.06),
          },
        },
        text: { color: foreground },
      },
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: 0 } } },
    MuiDivider: { styleOverrides: { root: { borderColor: hairline } } },
    MuiPaper: {
      defaultProps: { square: true, elevation: 0 },
      styleOverrides: { root: { backgroundImage: "none" } },
    },
    MuiCard: {
      defaultProps: { square: true, elevation: 0 },
      styleOverrides: {
        root: { position: "relative", backgroundColor: surface },
      },
    },
    MuiAccordion: {
      defaultProps: { square: true, disableGutters: true, elevation: 0 },
      styleOverrides: {
        root: {
          backgroundColor: "transparent",
          borderBottom: `1px solid ${hairline}`,
          "&::before": { display: "none" },
        },
      },
    },
    MuiAccordionSummary: {
      styleOverrides: { root: { padding: "8px var(--pad-cell)" } },
    },
    MuiAccordionDetails: {
      styleOverrides: { root: { padding: "0 var(--pad-cell) 24px" } },
    },
    MuiAppBar: {
      defaultProps: { color: "transparent", elevation: 0, position: "fixed" },
      styleOverrides: { root: { backgroundImage: "none", boxShadow: "none" } },
    },
    MuiTextField: { defaultProps: { variant: "standard", fullWidth: true } },
    MuiInputLabel: {
      defaultProps: { shrink: true },
      styleOverrides: {
        standard: {
          position: "relative",
          transform: "none",
          marginBottom: 6,
          fontFamily: fontMono,
          fontSize: 12,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: labelColor,
          "&.Mui-focused": { color: foreground },
          "& .MuiFormLabel-asterisk": { color: red },
        },
      },
    },
    MuiInput: {
      styleOverrides: {
        root: {
          fontSize: 16,
          "label + &, .MuiInputLabel-root + &": { marginTop: 0 },
          "&::before": { borderBottomColor: stone },
          "&:hover:not(.Mui-disabled, .Mui-error)::before": {
            borderBottomColor: foreground,
          },
          "&::after": { borderBottomColor: red },
        },
        input: {
          padding: "10px 0 12px",
          "&::placeholder": { color: alpha(foreground, 0.5), opacity: 0.6 },
        },
      },
    },
    MuiCheckbox: {
      styleOverrides: {
        root: { color: stone, "&.Mui-checked": { color: red } },
      },
    },
    MuiList: { styleOverrides: { root: { paddingTop: 0, paddingBottom: 0 } } },
    MuiMenu: {
      styleOverrides: {
        paper: { border: `1px solid ${red}`, backgroundColor: surface },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: { backgroundColor: surface, borderLeft: `1px solid ${hairline}` },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottom: `1px solid ${hairline}`, padding: "14px 16px" },
        head: {
          fontFamily: fontMono,
          fontSize: 12,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: labelColor,
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 0,
          fontFamily: fontMono,
          fontSize: 11,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 0, border: `1px solid ${hairline}` },
      },
    },
    MuiFormHelperText: { styleOverrides: { root: { marginLeft: 0 } } },
  };
};

const palettes = {
  light: {
    mode: "light" as const,
    primary: { main: red, contrastText: paper },
    secondary: { main: stone, contrastText: paper },
    background: { default: paper, paper: white },
    text: { primary: ink, secondary: paperBody, disabled: stone },
    divider: paperLine,
    line: paperLine,
    muted: stone,
  },
  dark: {
    mode: "dark" as const,
    primary: { main: red, contrastText: paper },
    secondary: { main: stone, contrastText: paper },
    background: { default: ink, paper: ink },
    text: { primary: paper, secondary: text, disabled: stone },
    divider: line,
    line,
    muted,
  },
};

const buildTheme = (mode: "light" | "dark", direction: "ltr" | "rtl" = "ltr") => {
  const base = createTheme({
    direction,
    shape: { borderRadius: 0 },
    palette: palettes[mode],
    typography: buildTypography(mode),
  });
  const { augmentColor } = base.palette;

  return createTheme(base, {
    palette: {
      ink: augmentColor({ color: { main: ink, contrastText: paper }, name: "ink" }),
      paper: augmentColor({ color: { main: paper, contrastText: ink }, name: "paper" }),
      stone: augmentColor({ color: { main: stone, contrastText: paper }, name: "stone" }),
    },
    components: buildComponents(mode),
  });
};

export const lightTheme = buildTheme("light");
export const darkTheme = buildTheme("dark");

export function getThemedTheme(
  mode: PaletteMode,
  direction: "ltr" | "rtl" = "ltr",
) {
  if (direction === "ltr") return mode === "light" ? lightTheme : darkTheme;
  return buildTheme(mode, direction);
}

/** Square hairlines for the admin tables, matching the Swissli brand. */
export const dataGridStyle = (theme: Theme): object => {
  const isDark = theme.palette.mode === "dark";
  return {
    borderRadius: 0,
    border: "1px solid",
    borderColor: "divider",
    "& .MuiDataGrid-columnHeaderTitle, & .MuiDataGrid-cell": {
      fontVariantNumeric: "tabular-nums",
    },
    "& .MuiDataGrid-cell[data-field='email'], & .MuiDataGrid-cell[data-field='sourceUrl'], & .MuiDataGrid-cell[data-field='_id']": {
      fontFamily: fontMono,
    },
    "& .MuiDataGrid-row:nth-of-type(odd)": {
      backgroundColor: isDark ? "rgba(255, 255, 255, 0.04)" : primaryColorOpaqueTen,
    },
    "& .MuiDataGrid-row:hover": {
      backgroundColor: isDark ? "rgba(255, 255, 255, 0.08)" : alpha(red, 0.16),
    },
  };
};
