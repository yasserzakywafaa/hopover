import { Box, Button, Typography } from "@mui/material";

import { ArrowForward } from "@mui/icons-material";
import { PREVIEW_SECTION_ID } from "src/components/shared/ApplicationBar/ApplicationBar";
import { scrollToSection } from "@yasserzakywafaa/client-core/web";
import { trackEvent } from "src/shared/utils/ga4";
import { useTranslation } from "react-i18next";

/** The inverse block that closes the page (Swissli ClosingCta). */
const ClosingCta = () => {
  const { t } = useTranslation("page");

  return (
    <Box
      component="section"
      sx={{
        bgcolor: "var(--block-bg)",
        color: "var(--block-fg)",
        p: { xs: "48px var(--pad)", md: "80px var(--pad)" },
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        alignItems: { md: "flex-end" },
        justifyContent: "space-between",
        gap: 4,
      }}
    >
      <Box>
        <Typography variant="display" component="h2" sx={{ color: "inherit", maxWidth: 620 }}>
          {t("features.closing.title")}
        </Typography>
        <Typography variant="body1" sx={{ mt: 2, color: "var(--block-body)" }}>
          {t("features.closing.subtitle")}
        </Typography>
      </Box>
      <Button
        color="primary"
        size="large"
        endIcon={<ArrowForward />}
        onClick={() => {
          trackEvent("cta_click", { cta: "closing" });
          scrollToSection(PREVIEW_SECTION_ID);
        }}
      >
        {t("features.closing.cta")}
      </Button>
    </Box>
  );
};

export default ClosingCta;
