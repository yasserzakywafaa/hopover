import { Box, Skeleton, Typography } from "@mui/material";

import { MoveSummary } from "src/shared/types/move";
import { useCountUp } from "./useCountUp";
import { useTranslation } from "react-i18next";

const Tile = ({
  value,
  label,
  index,
}: {
  value: number;
  label: string;
  index: number;
}) => {
  const shown = useCountUp(value);
  return (
    <Box
      sx={{
        p: "var(--pad-cell)",
        borderTop: "1px solid var(--line)",
        borderLeft: {
          xs: index % 2 ? "1px solid var(--line)" : "none",
          md: index % 4 ? "1px solid var(--line)" : "none",
        },
      }}
    >
      <Typography
        sx={{
          fontSize: { xs: 34, md: 44 },
          lineHeight: 1,
          fontWeight: 700,
          letterSpacing: "-1.5px",
          color: "text.primary",
        }}
      >
        {shown.toLocaleString()}
      </Typography>
      <Typography variant="label" component="p" sx={{ mt: 1.25 }}>
        {label}
      </Typography>
    </Box>
  );
};

/** "What we found" — real counts from the Reader, animated in. */
const FoundStats = ({ found }: { found?: MoveSummary["found"] }) => {
  const { t } = useTranslation("page");
  const items = found
    ? [
        { value: found.products, label: t("move.found.products") },
        { value: found.urls, label: t("move.found.urls") },
        { value: found.images, label: t("move.found.images") },
        { value: found.pages, label: t("move.found.pages") },
      ]
    : [];

  return (
    <Box component="section" sx={{ borderBottom: "1px solid var(--line)" }}>
      <Box sx={{ p: "var(--pad)", pb: 3 }}>
        <Typography variant="label" component="p" sx={{ mb: 1.5 }}>
          {t("move.found.label")}
        </Typography>
        <Typography variant="h3" component="h2">
          {t("move.found.title")}
        </Typography>
        <Typography variant="body2" sx={{ mt: 1, maxWidth: 640 }}>
          {t("move.found.body")}
        </Typography>
      </Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
        }}
      >
        {found
          ? items.map((item, index) => (
              <Tile key={item.label} index={index} {...item} />
            ))
          : [0, 1, 2, 3].map((i) => (
              <Box
                key={i}
                sx={{
                  p: "var(--pad-cell)",
                  borderTop: "1px solid var(--line)",
                  borderLeft: { md: i ? "1px solid var(--line)" : "none" },
                }}
              >
                <Skeleton variant="rectangular" width="50%" height={40} />
                <Skeleton width="70%" sx={{ mt: 1 }} />
              </Box>
            ))}
      </Box>
    </Box>
  );
};

export default FoundStats;
