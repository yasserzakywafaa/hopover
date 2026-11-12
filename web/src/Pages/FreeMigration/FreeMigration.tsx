import { Box, Link, Typography } from "@mui/material";
import { Trans, useTranslation } from "react-i18next";
import {
  createBreadcrumbSchema,
  createFAQPageSchema,
  createWebPageSchema,
  useSchemaOrg,
} from "src/shared/utils/schemaOrg";
import { useEffect, useMemo, useRef } from "react";

import Faq, { FaqItem } from "../Features/features/Faq";
import { FeaturesContextProvider } from "../Features/store/Provider";
import Hero from "../Features/features/Hero";
import Page from "src/components/shared/Page/Page";
import PricingPlans from "src/components/shared/Pricing/PricingPlans";
import { Link as RouterLink } from "react-router-dom";
import Section from "src/components/shared/Section/Section";
import StartMoveForm from "../Features/features/StartMoveForm";
import { routes } from "src/application/routes";
import { trackEvent } from "src/shared/utils/ga4";
import { useLaunchOffer } from "src/shared/hooks/useLaunchOffer";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";

/** The SEO guide is English-only for now, so every locale links the English post. */
const SEO_POST_PATH = "/en/blog/squarespace-to-shopify-seo";

interface Step {
  title: string;
  body: string;
}

/**
 * "X of 100 spots left", filled in the browser. The prerendered HTML carries
 * the neutral fallback so a static page never shows a stale number.
 */
const SpotCounter = () => {
  const { t } = useTranslation("page");
  const { offer, ended } = useLaunchOffer();
  const text = offer
    ? t("freeMigration.counter.left", { remaining: offer.remaining, limit: offer.limit })
    : ended
      ? t("freeMigration.counter.ended")
      : t("freeMigration.counter.fallback");
  return (
    <Box
      data-testid="free-spots"
      sx={{ mt: 3, display: "inline-flex", alignItems: "center", gap: 1.25, px: 1.5, py: 0.75, border: "1px solid var(--line)" }}
    >
      <Box sx={{ width: 8, height: 8, bgcolor: ended ? "text.disabled" : "primary.main", flexShrink: 0 }} />
      <Typography variant="body2" sx={{ fontFamily: "'Geist Mono', monospace", color: "text.primary" }}>
        {text}
      </Typography>
    </Box>
  );
};

/** A bulleted list in the page's square-dot style. */
const DotList = ({ items }: { items: string[] }) => (
  <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.5, maxWidth: 760 }}>
    {items.map((item) => (
      <Box component="li" key={item} sx={{ display: "flex", gap: 1.5, alignItems: "baseline" }}>
        <Box sx={{ width: 8, height: 8, bgcolor: "primary.main", flexShrink: 0, transform: "translateY(-1px)" }} />
        <Typography variant="body1">{item}</Typography>
      </Box>
    ))}
  </Box>
);

/** Numbered cells, like the home page's "How it works". */
const Steps = ({ items }: { items: Step[] }) => (
  <Box
    component="ol"
    sx={{
      listStyle: "none",
      m: 0,
      p: 0,
      display: "grid",
      gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(4, 1fr)" },
      borderTop: "1px solid var(--line)",
    }}
  >
    {items.map((step, index) => (
      <Box
        component="li"
        key={step.title}
        sx={{
          p: "var(--pad-cell)",
          borderRight: { md: "1px solid var(--line)" },
          borderBottom: { xs: "1px solid var(--line)", md: 0 },
          "&:last-of-type": { borderRight: 0, borderBottom: 0 },
          display: "flex",
          flexDirection: "column",
          gap: 1.5,
        }}
      >
        <Typography variant="label" component="span" sx={{ color: "var(--red-text)" }}>
          {String(index + 1).padStart(2, "0")}
        </Typography>
        <Typography variant="h4" component="h3">
          {step.title}
        </Typography>
        <Typography variant="body2">{step.body}</Typography>
      </Box>
    ))}
  </Box>
);

/**
 * /:locale/free-migration: the launch offer's landing page. It owns the
 * "free Squarespace to Shopify migration" query; the blog post announces it.
 * When the offer ends the URL stays and the copy switches (never 404 it).
 */
const FreeMigrationPage = () => {
  const { t } = useTranslation("page");
  const localizedPath = useLocalizedPath();
  const { offer, ended, loaded } = useLaunchOffer();
  const path = localizedPath(routes.freeMigration);
  const title = t("freeMigration.pageTitle");
  const description = t("freeMigration.seoDescription");
  const faq = t("freeMigration.faq.items", { returnObjects: true }) as FaqItem[];
  const copyKey = ended ? "freeMigration.ended" : "freeMigration";

  const schemas = useMemo(
    () => ({
      page: createWebPageSchema(title, description, path),
      breadcrumb: createBreadcrumbSchema([
        { name: "Hopover", url: localizedPath(routes.features) },
        { name: t("freeMigration.breadcrumb"), url: path },
      ]),
      faq: createFAQPageSchema(
        faq.map((item) => ({ question: item.q, answer: item.a })),
        path,
      ),
    }),
    [t, path],
  );
  useSchemaOrg(schemas.page, "free-migration-webpage-schema");
  useSchemaOrg(schemas.breadcrumb, "free-migration-breadcrumb-schema");
  useSchemaOrg(schemas.faq, "free-migration-faq-schema");

  // One view event per visit, once we know whether spots are left.
  const viewed = useRef(false);
  useEffect(() => {
    if (!loaded || viewed.current) return;
    viewed.current = true;
    trackEvent("free_offer_view", {
      promo: "launch",
      state: offer ? "active" : ended ? "ended" : "unknown",
      remaining: offer?.remaining,
    });
  }, [loaded, offer, ended]);

  const linkSx = { color: "text.primary", fontWeight: 500 };

  return (
    <FeaturesContextProvider>
      <Page title={title} seo={{ description, segment: routes.freeMigration }}>
        <Hero copyKey={copyKey} extra={<SpotCounter />} />

        <Section
          id="included"
          label={t("freeMigration.included.label")}
          title={t("freeMigration.included.title")}
          subtitle={t("freeMigration.included.subtitle")}
        >
          <DotList items={t("freeMigration.included.items", { returnObjects: true }) as string[]} />
        </Section>

        {ended ? (
          <Section id="pricing-plans" label={t("pricing.label")} title={t("pricing.title")} subtitle={t("pricing.subtitle")} flush>
            <PricingPlans />
          </Section>
        ) : (
          <>
            <Section id="qualify" label={t("freeMigration.qualify.label")} title={t("freeMigration.qualify.title")}>
              <DotList items={t("freeMigration.qualify.items", { returnObjects: true }) as string[]} />
              <Typography variant="body1" sx={{ mt: 3, maxWidth: 720 }}>
                {t("freeMigration.qualify.bigger")}
              </Typography>
            </Section>

            <Section id="claim" label={t("freeMigration.claim.label")} title={t("freeMigration.claim.title")} flush>
              <Steps items={t("freeMigration.claim.steps", { returnObjects: true }) as Step[]} />
            </Section>

            <Section
              id="ask"
              label={t("freeMigration.ask.label")}
              title={t("freeMigration.ask.title")}
              subtitle={t("freeMigration.ask.body")}
              flush
            />
          </>
        )}

        <Section
          id="not-moved"
          label={t("freeMigration.notMoved.label")}
          title={t("freeMigration.notMoved.title")}
          subtitle={t("freeMigration.notMoved.subtitle")}
        >
          <DotList items={t("freeMigration.notMoved.items", { returnObjects: true }) as string[]} />
          <Typography variant="body1" sx={{ mt: 3, maxWidth: 720 }}>
            <Trans
              t={t}
              i18nKey="freeMigration.more"
              components={{
                pricing: <Link component={RouterLink} to={localizedPath(routes.pricing)} sx={linkSx} />,
                compare: <Link component={RouterLink} to={`${localizedPath(routes.features)}#compare`} sx={linkSx} />,
                seo: <Link component={RouterLink} to={SEO_POST_PATH} sx={linkSx} />,
              }}
            />
          </Typography>
        </Section>

        <Faq items={faq} only />

        <Section
          id="start-free"
          label={t("freeMigration.final.label")}
          title={t(ended ? "freeMigration.final.titleEnded" : "freeMigration.final.title")}
          sx={{ borderBottom: 0 }}
        >
          <Box sx={{ maxWidth: 560 }}>
            <StartMoveForm idSuffix="-final" />
          </Box>
        </Section>
      </Page>
    </FeaturesContextProvider>
  );
};

export default FreeMigrationPage;
