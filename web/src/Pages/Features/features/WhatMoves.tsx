import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";

import Section from "src/components/shared/Section/Section";
import { useTranslation } from "react-i18next";

/** Every paid plan moves the same things; "source" needs a read-only API key or a product CSV export. */
type Availability = "yes" | "source";

interface Row {
  item: string;
  included: Availability;
}

const marks: Record<Availability, string> = { yes: "✓", source: "◐" };

const Mark = ({ value, label }: { value: Availability; label: string }) => (
  <Box
    component="span"
    title={label}
    aria-label={label}
    sx={{ fontFamily: "monospace", fontSize: 16, color: value === "yes" ? "primary.main" : "text.primary" }}
  >
    {marks[value]}
  </Box>
);

const WhatMoves = () => {
  const { t } = useTranslation("page");
  const rows = t("features.moves.rows", { returnObjects: true }) as Row[];
  const legend = (key: Availability) => t(`features.moves.legend.${key}`);

  return (
    <Section id="what-moves" label={t("features.moves.label")} title={t("features.moves.title")} subtitle={t("features.moves.subtitle")} flush>
      <TableContainer sx={{ borderTop: "1px solid var(--line)" }}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell sx={{ pl: "var(--pad)" }}>{t("features.moves.columns.item")}</TableCell>
              <TableCell align="center" sx={{ pr: "var(--pad)" }}>
                {t("features.moves.columns.included")}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.item}>
                <TableCell sx={{ pl: "var(--pad)", color: "text.primary" }}>{row.item}</TableCell>
                <TableCell align="center" sx={{ pr: "var(--pad)" }}>
                  <Mark value={row.included} label={legend(row.included)} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Box sx={{ p: "var(--pad)", display: "grid", gap: 2 }}>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: "8px 24px" }}>
          {(["yes", "source"] as Availability[]).map((key) => (
            <Typography key={key} variant="body2" sx={{ display: "flex", gap: 1 }}>
              <Mark value={key} label={legend(key)} /> {legend(key)}
            </Typography>
          ))}
        </Box>
        <Typography variant="body2" sx={{ color: "text.secondary", maxWidth: 720 }}>
          {t("features.moves.notMoved")}
        </Typography>
      </Box>
    </Section>
  );
};

export default WhatMoves;
