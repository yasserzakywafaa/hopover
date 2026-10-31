import { Box, SxProps, Theme, Typography } from "@mui/material";

interface SectionProps {
  id?: string;
  label?: string;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
  /** Remove the inner padding (for tables and grids that draw their own cells). */
  flush?: boolean;
  /** Render the title as the page's h1 (first section of a page). */
  isPageTitle?: boolean;
  sx?: SxProps<Theme>;
}

/**
 * One band of the hairline frame (Swissli SectionHead + Row): a mono label,
 * a heading, then the content. Sections stack with a 1px rule between them.
 */
const Section = ({ id, label, title, subtitle, children, flush, isPageTitle, sx }: SectionProps) => (
  <Box
    component="section"
    id={id}
    aria-labelledby={id && title ? `${id}-title` : undefined}
    sx={{ borderBottom: "1px solid var(--line)", ...sx }}
  >
    {(label || title) && (
      <Box sx={{ p: "var(--pad)", pb: flush ? "var(--pad)" : 0 }}>
        {label && (
          <Typography variant="label" component="p" sx={{ mb: 2 }}>
            {label}
          </Typography>
        )}
        {title && (
          <Typography
            variant={isPageTitle ? "h1" : "h2"}
            id={id ? `${id}-title` : undefined}
            sx={{ maxWidth: 720 }}
          >
            {title}
          </Typography>
        )}
        {subtitle && (
          <Typography variant="body1" sx={{ mt: 2, maxWidth: 640, color: "text.secondary" }}>
            {subtitle}
          </Typography>
        )}
      </Box>
    )}
    <Box sx={{ p: flush ? 0 : "var(--pad)" }}>{children}</Box>
  </Box>
);

export default Section;
