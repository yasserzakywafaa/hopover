import { Box, Typography } from "@mui/material";
import { NICHES, Niche, nicheSegment } from "./niches";

import { ArrowForward } from "@mui/icons-material";
import { Link as RouterLink } from "react-router-dom";
import Section from "src/components/shared/Section/Section";
import { trackEvent } from "src/shared/utils/ga4";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { useTranslation } from "react-i18next";

/**
 * Crawlable links to every niche page (internal links are how Google and
 * answer engines find them). On a niche page, the current one is left out.
 */
const NicheLinks = ({ current }: { current?: Niche }) => {
  const { t } = useTranslation("page");
  const localizedPath = useLocalizedPath();
  const niches = NICHES.filter((niche) => niche !== current);

  return (
    <Section
      id="stores-we-move"
      label={t(current ? "niches.common.relatedLabel" : "niches.common.listLabel")}
      title={current ? undefined : t("niches.common.listTitle")}
      subtitle={current ? undefined : t("niches.common.listSubtitle")}
      flush
    >
      <Box
        component="ul"
        sx={{
          listStyle: "none",
          m: 0,
          p: 0,
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
          borderTop: "1px solid var(--line)",
        }}
      >
        {niches.map((niche) => (
          <Box
            component="li"
            key={niche}
            sx={{ borderRight: "1px solid var(--line)", borderBottom: "1px solid var(--line)", "&:nth-of-type(4n)": { borderRight: { lg: 0 } } }}
          >
            <Box
              component={RouterLink}
              to={localizedPath(nicheSegment(niche))}
              onClick={() => trackEvent("niche_link_click", { target_niche: niche })}
              sx={{
                p: "var(--pad-cell)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 1.5,
                color: "text.primary",
                textDecoration: "none",
                "&:hover": { bgcolor: "var(--surface-panel)" },
                "&:hover svg": { transform: "translateX(3px)" },
              }}
            >
              <Typography variant="h5" component="span">
                {t(`niches.${niche}.link`)}
              </Typography>
              <ArrowForward fontSize="small" sx={{ color: "primary.main", transition: "transform 150ms" }} />
            </Box>
          </Box>
        ))}
      </Box>
    </Section>
  );
};

export default NicheLinks;
