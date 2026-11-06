import { Box, Typography } from "@mui/material";

import { MoveSummary } from "src/shared/types/move";
import { useTranslation } from "react-i18next";

type Design = NonNullable<MoveSummary["design"]>;

const Cell = ({
  label,
  children,
  index,
}: {
  label: string;
  children: React.ReactNode;
  index: number;
}) => (
  <Box
    sx={{
      p: "var(--pad-cell)",
      borderTop: "1px solid var(--line)",
      borderLeft: { md: index ? "1px solid var(--line)" : "none" },
      minWidth: 0,
    }}
  >
    <Typography variant="label" component="p" sx={{ mb: 2 }}>
      {label}
    </Typography>
    {children}
  </Box>
);

/** "Your design, extracted": colours, fonts and home-page layout. */
const DesignExtract = ({ design }: { design: Design }) => {
  const { t } = useTranslation("page");
  const fontRow = (role: "heading" | "body") => {
    const source = design.fonts[role];
    const shopify =
      design.fonts[role === "heading" ? "headingShopify" : "bodyShopify"];
    const same = shopify && shopify.toLowerCase() === source.toLowerCase();
    return (
      <Box sx={{ mb: 1.5 }}>
        <Typography
          sx={{
            color: "text.primary",
            fontSize: role === "heading" ? 22 : 16,
            fontWeight: role === "heading" ? 700 : 400,
            lineHeight: 1.2,
          }}
        >
          {source}
        </Typography>
        <Typography variant="body2" sx={{ fontSize: 13 }}>
          {t(`move.design.${role}`)}
          {shopify && !same && ` → ${shopify}`}
        </Typography>
      </Box>
    );
  };

  return (
    <Box component="section" sx={{ borderBottom: "1px solid var(--line)" }}>
      <Box sx={{ p: "var(--pad)", pb: 3 }}>
        <Typography variant="label" component="p" sx={{ mb: 1.5 }}>
          {t("move.design.label")}
        </Typography>
        <Typography variant="h3" component="h2">
          {t("move.design.title")}
        </Typography>
      </Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr 1fr" },
        }}
      >
        <Cell label={t("move.design.colors")} index={0}>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
            {design.colors.map((color) => (
              <Box key={color} sx={{ textAlign: "left" }}>
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    bgcolor: color,
                    border: "1px solid var(--line)",
                  }}
                />
                <Typography
                  variant="label"
                  sx={{ fontSize: 9, display: "block", mt: 0.5 }}
                >
                  {color}
                </Typography>
              </Box>
            ))}
          </Box>
        </Cell>
        <Cell label={t("move.design.fonts")} index={1}>
          {fontRow("heading")}
          {fontRow("body")}
        </Cell>
        <Cell label={t("move.design.layout")} index={2}>
          <Box
            component="ol"
            sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 0.75 }}
          >
            {design.sections.slice(0, 7).map((kind, i) => (
              <Box
                component="li"
                key={`${kind}-${i}`}
                sx={{ display: "flex", gap: 1.5, alignItems: "baseline" }}
              >
                <Typography
                  variant="label"
                  sx={{ color: "var(--red)", fontSize: 11 }}
                >
                  {String(i + 1).padStart(2, "0")}
                </Typography>
                <Typography variant="body2" sx={{ color: "text.primary" }}>
                  {t(`move.sections.${kind}`, kind)}
                </Typography>
              </Box>
            ))}
          </Box>
        </Cell>
      </Box>
    </Box>
  );
};

export default DesignExtract;
