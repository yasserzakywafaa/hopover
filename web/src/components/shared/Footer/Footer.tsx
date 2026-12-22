import { Box, Link, Typography } from "@mui/material";

import APP_CONSTANTS from "src/application/shared/app_constants";
import Logo from "../Logo";
import { NICHES, nicheSegment } from "src/Pages/Niche/niches";
import { routes } from "src/application/routes";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { useNavigate } from "react-router-dom";
import { useNow } from "src/shared/hooks/useNow";
import { useTranslation } from "react-i18next";

const { SWISSLI_URL } = APP_CONSTANTS;

/** Swissli-style footer: hairline rows, mono labels, product-of-Swissli line. */
const Footer = () => {
  const year = useNow().getFullYear();
  const { t } = useTranslation("common");
  const { t: tPage } = useTranslation("page");
  const navigate = useNavigate();
  const localizedPath = useLocalizedPath();

  const go = (segment: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    navigate(localizedPath(segment));
  };

  const columns = [
    {
      title: t("footer.product"),
      links: [
        { label: t("nav.howItWorks"), href: `${localizedPath(routes.features)}#how-it-works`, segment: null },
        { label: t("nav.pricing"), href: localizedPath(routes.pricing), segment: routes.pricing },
        { label: t("footer.freeMigration"), href: localizedPath(routes.freeMigration), segment: routes.freeMigration },
        { label: t("nav.compare"), href: `${localizedPath(routes.features)}#compare`, segment: null },
      ],
    },
    {
      title: t("footer.movesFor"),
      links: NICHES.map((niche) => ({
        label: tPage(`niches.${niche}.link`),
        href: localizedPath(nicheSegment(niche)),
        segment: nicheSegment(niche) as string | null,
      })),
    },
    {
      title: t("footer.company"),
      links: [
        { label: t("nav.blog"), href: localizedPath(routes.blog), segment: routes.blog },
        { label: t("nav.contact"), href: localizedPath(routes.contact), segment: routes.contact },
        { label: t("footer.privacyPolicy"), href: localizedPath(routes.privacyPolicy), segment: routes.privacyPolicy },
        { label: t("footer.termsAndConditions"), href: localizedPath(routes.termsAndConditions), segment: routes.termsAndConditions },
      ],
    },
  ];

  return (
    <Box
      component="footer"
      sx={{ borderTop: "1px solid", borderColor: "divider", bgcolor: "background.default" }}
    >
      <Box
        sx={{
          maxWidth: "calc(var(--col) + 2px)",
          mx: "auto",
          borderLeft: { md: "1px solid var(--line)" },
          borderRight: { md: "1px solid var(--line)" },
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "2fr 1fr 1fr 1fr" },
        }}
      >
        <Box sx={{ p: "var(--pad)", display: "flex", flexDirection: "column", gap: 2 }}>
          <Logo size={26} />
          <Typography variant="body2" sx={{ maxWidth: 360 }}>
            {t("footer.tagline")}
          </Typography>
        </Box>

        {columns.map((column) => (
          <Box
            key={column.title}
            sx={{
              p: "var(--pad)",
              borderTop: { xs: "1px solid var(--line)", md: 0 },
              borderLeft: { md: "1px solid var(--line)" },
              display: "flex",
              flexDirection: "column",
              gap: 1.25,
            }}
          >
            <Typography variant="label" sx={{ mb: 1 }}>
              {column.title}
            </Typography>
            {column.links.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={link.segment !== null ? go(link.segment) : undefined}
                variant="body2"
                sx={{ color: "text.secondary", "&:hover": { color: "text.primary" } }}
              >
                {link.label}
              </Link>
            ))}
          </Box>
        ))}
      </Box>

      <Box sx={{ borderTop: "1px solid", borderColor: "divider" }}>
        <Box
          sx={{
            maxWidth: "calc(var(--col) + 2px)",
            mx: "auto",
            px: "var(--pad)",
            py: 2.5,
            display: "flex",
            flexWrap: "wrap",
            gap: 1,
            justifyContent: "space-between",
          }}
        >
          <Typography variant="label">
            © {year} Hopover
          </Typography>
          <Typography variant="label">
            {t("footer.productOf")}{" "}
            <Link href={SWISSLI_URL} target="_blank" rel="noopener" underline="always" sx={{ color: "text.primary" }}>
              Swissli
            </Link>
          </Typography>
        </Box>
      </Box>
    </Box>
  );
};

export default Footer;
