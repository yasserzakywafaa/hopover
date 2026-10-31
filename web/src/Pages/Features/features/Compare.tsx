import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from "@mui/material";

import Section from "src/components/shared/Section/Section";
import { useTranslation } from "react-i18next";

interface Row {
  option: string;
  price: string;
  time: string;
  design: string;
  preview: string;
}

const columns: (keyof Row)[] = ["option", "price", "time", "design", "preview"];

const Compare = () => {
  const { t } = useTranslation("page");
  const rows = t("features.compare.rows", { returnObjects: true }) as Row[];

  return (
    <Section id="compare" label={t("features.compare.label")} title={t("features.compare.title")} flush>
      <TableContainer sx={{ borderTop: "1px solid var(--line)" }}>
        <Table sx={{ minWidth: 720 }}>
          <TableHead>
            <TableRow>
              {columns.map((column, index) => (
                <TableCell key={column} sx={index === 0 ? { pl: "var(--pad)" } : undefined}>
                  {t(`features.compare.columns.${column}`)}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, rowIndex) => {
              const isUs = rowIndex === rows.length - 1;
              return (
                <TableRow
                  key={row.option}
                  sx={isUs ? { bgcolor: "var(--surface-panel)", "& td": { color: "text.primary", fontWeight: 500 } } : undefined}
                >
                  {columns.map((column, index) => (
                    <TableCell
                      key={column}
                      sx={{
                        ...(index === 0 && { pl: "var(--pad)", color: "text.primary" }),
                        ...(isUs && index === 0 && { boxShadow: "inset 3px 0 0 var(--red)" }),
                      }}
                    >
                      {row[column]}
                    </TableCell>
                  ))}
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
