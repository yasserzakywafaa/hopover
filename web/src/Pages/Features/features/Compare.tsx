import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import { Check, Close, Remove } from "@mui/icons-material";

import Section from "src/components/shared/Section/Section";
import { useTranslation } from "react-i18next";

interface Row {
  option: string;
  price: string;
  time: string;
  design: string;
  preview: string;
}

type Verdict = "yes" | "partly" | "no";

const columns: (keyof Row)[] = ["option", "price", "time", "design", "preview"];

/**
 * How each option scores on the two columns that matter, in row order (the
 * copy is translated, the verdict is not). The last row is always Hopover.
 */
const VERDICTS: Record<"design" | "preview", Verdict>[] = [
  { design: "no", preview: "no" }, // data apps
  { design: "no", preview: "no" }, // do it yourself
  { design: "partly", preview: "no" }, // freelancer
  { design: "partly", preview: "partly" }, // agency
  { design: "yes", preview: "yes" }, // Hopover
];

/** First column stays visible while the table scrolls sideways on phones. */
const stickyFirst = (background: string) => ({
  position: "sticky" as const,
  left: 0,
  zIndex: 1,
  bgcolor: background,
});

const VerdictIcon = ({ verdict }: { verdict: Verdict }) => {
  const sx = { fontSize: 18, flexShrink: 0 };
  if (verdict === "yes") return <Check sx={{ ...sx, color: "var(--red)" }} />;
  if (verdict === "partly") return <Remove sx={{ ...sx, color: "text.secondary" }} />;
  return <Close sx={{ ...sx, color: "text.disabled" }} />;
};

const Compare = () => {
  const { t } = useTranslation("page");
  const rows = t("features.compare.rows", { returnObjects: true }) as Row[];
  const lastIndex = rows.length - 1;

  return (
    <Section id="compare" label={t("features.compare.label")} title={t("features.compare.title")} flush>
      {/* Focusable so keyboard users can scroll the table sideways on small screens. */}
      <TableContainer tabIndex={0} role="region" aria-label={t("features.compare.title")} sx={{ borderTop: "1px solid var(--line)" }}>
        <Table sx={{ minWidth: 760, borderCollapse: "separate", borderSpacing: 0 }}>
          <TableHead>
            <TableRow>
              {columns.map((column, index) => (
                <TableCell key={column} sx={index === 0 ? { pl: "var(--pad)", ...stickyFirst("var(--surface)") } : undefined}>
                  {t(`features.compare.columns.${column}`)}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, rowIndex) => {
              const isUs = rowIndex === lastIndex;
              const verdict = VERDICTS[rowIndex] ?? { design: "no", preview: "no" };

              return (
                <TableRow
                  key={row.option}
                  sx={
                    isUs
                      ? {
                          bgcolor: "var(--block-bg)",
                          "& td": {
                            color: "var(--block-fg)",
                            borderBottom: "none",
                            py: 3.5,
                            fontSize: { xs: 16, md: 17 },
                            fontWeight: 600,
                          },
                        }
                      : { "& td": { color: "text.secondary" } }
                  }
                >
                  {columns.map((column, index) => {
                    const isVerdict = column === "design" || column === "preview";
                    return (
                      <TableCell
                        key={column}
                        sx={{
                          ...(index === 0 && { pl: "var(--pad)", ...stickyFirst(isUs ? "var(--block-bg)" : "var(--surface)") }),
                          ...(!isUs && index === 0 && { color: "text.primary" }),
                          ...(isUs && index === 0 && { boxShadow: "inset 6px 0 0 var(--red)" }),
                        }}
                      >
                        {index === 0 && isUs ? (
                          <Box>
                            <Typography component="span" sx={{ font: "inherit", fontSize: { xs: 20, md: 22 }, fontWeight: 700, letterSpacing: "-0.5px", display: "block" }}>
                              {row.option}
                            </Typography>
                            <Typography
                              component="span"
                              sx={{
                                display: "inline-block",
                                mt: 0.75,
                                px: 1,
                                py: 0.25,
                                bgcolor: "var(--red)",
                                color: "#FAFAF8",
                                fontFamily: "'Geist Mono', monospace",
                                fontSize: 11,
                                letterSpacing: "1.4px",
                                textTransform: "uppercase",
                              }}
                            >
                              {t("features.compare.badge")}
                            </Typography>
                          </Box>
                        ) : isVerdict ? (
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                            <VerdictIcon verdict={verdict[column]} />
                            <span>{row[column]}</span>
                          </Box>
                        ) : (
                          row[column]
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Section>
  );
};

export default Compare;
