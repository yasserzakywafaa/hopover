import { ArrowOutward, Close } from "@mui/icons-material";
import { Box, Button, Typography } from "@mui/material";
import { CheckBadge, SectionHead, StepMarker } from "./ui";
import { FullMoveReport, MoveSummary } from "src/shared/types/move";

import { SHOPIFY_DOMAINS_HELP_URL } from "./helpers";
import { useCountUp } from "../useCountUp";
import { useTranslation } from "react-i18next";

const Count = ({
  value,
  of,
  label,
  wide,
}: {
  value: number;
  of?: number;
  label: string;
  wide?: boolean;
}) => {
  const shown = useCountUp(value);
  return (
    <Box
      sx={{
        p: "var(--pad-cell)",
        bgcolor: "var(--surface)",
        gridColumn: wide ? "span 2" : undefined,
        minWidth: 0,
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
        {of !== undefined && (
          <Box
            component="span"
            sx={{
              fontSize: "0.5em",
              color: "text.secondary",
              letterSpacing: "-0.5px",
              ml: 0.75,
            }}
          >
            / {of.toLocaleString()}
          </Box>
        )}
      </Typography>
      <Typography variant="label" component="p" sx={{ mt: 1.25 }}>
        {label}
      </Typography>
    </Box>
  );
};

/** Counts on a hairline grid (1px gaps over the line colour): products wide, then six tiles. */
const Counts = ({ report }: { report: FullMoveReport }) => {
  const { t } = useTranslation("page");
  const tiles = [
    { value: report.products.hidden, label: t("move.handover.counts.hidden") },
    { value: report.collections, label: t("move.handover.counts.collections") },
    { value: report.pages, label: t("move.handover.counts.pages") },
    { value: report.articles, label: t("move.handover.counts.articles") },
    { value: report.menus, label: t("move.handover.counts.menus") },
    {
      value: report.redirects.created,
      label: t("move.handover.counts.redirects"),
    },
  ];
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
        gap: "1px",
        bgcolor: "var(--line)",
        borderTop: "1px solid var(--line)",
      }}
    >
      <Count
        wide
        value={report.products.moved}
        of={report.products.inSource}
        label={t("move.handover.counts.products")}
      />
      {tiles.map((tile) => (
        <Count key={tile.label} {...tile} />
      ))}
    </Box>
  );
};

const Mismatches = ({ mismatches }: { mismatches: string[] }) => {
  const { t } = useTranslation("page");
  return (
    <Box
      sx={{
        p: "var(--pad-cell)",
        borderTop: "1px solid var(--line)",
        minWidth: 0,
      }}
    >
      <Typography variant="label" component="p" sx={{ mb: 2 }}>
        {t("move.handover.checked")}
      </Typography>
      {mismatches.length === 0 ? (
        <Box sx={{ display: "flex", gap: 1.5, alignItems: "center" }}>
          <CheckBadge />
          <Typography variant="body2" sx={{ color: "text.primary" }}>
            {t("move.handover.allGood")}
          </Typography>
        </Box>
      ) : (
        <>
          <Typography variant="body2" sx={{ color: "text.primary", mb: 1 }}>
            {t("move.handover.mismatches", { count: mismatches.length })}
          </Typography>
          <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
            {mismatches.map((item) => (
              <Box
                component="li"
                key={item}
                sx={{
                  display: "flex",
                  gap: 1.5,
                  alignItems: "flex-start",
                  py: 1.1,
                  borderBottom: "1px solid var(--line)",
                  "&:last-of-type": { borderBottom: "none" },
                }}
              >
                <Box
                  aria-hidden
                  sx={{
                    width: 22,
                    height: 22,
                    flexShrink: 0,
                    display: "grid",
                    placeItems: "center",
                    border: "1px solid var(--red)",
                    color: "var(--red)",
                    "& svg": { fontSize: 16 },
                  }}
                >
                  <Close />
                </Box>
                <Typography
                  variant="body2"
                  sx={{
                    color: "text.primary",
                    minWidth: 0,
                    overflowWrap: "anywhere",
                  }}
                >
                  {item}
                </Typography>
              </Box>
            ))}
          </Box>
        </>
      )}
    </Box>
  );
};

interface NextStep {
  key: string;
  href?: string;
  children?: React.ReactNode;
}

/** What the merchant does next: review, publish, domain, payments, and what we didn't move. */
const NextSteps = ({
  report,
  shop,
  notes,
}: {
  report: FullMoveReport;
  shop?: string;
  notes?: MoveSummary["notes"];
}) => {
  const { t } = useTranslation("page");
  const admin = shop ? `https://${shop}/admin` : undefined;
  const steps: NextStep[] = [
    { key: "review", href: report.theme?.previewUrl },
    {
      key: "publish",
      href: report.theme?.editorUrl ?? (admin && `${admin}/themes`),
    },
    { key: "domain", href: SHOPIFY_DOMAINS_HELP_URL },
    { key: "payments", href: admin && `${admin}/settings/payments` },
  ];
  if (notes?.length)
    steps.push({
      key: "notMoved",
      children: (
        <Box
          component="ul"
          sx={{ m: 0, mt: 1, pl: 2.25, display: "grid", gap: 0.5 }}
        >
          {notes.map((note) => (
            <Typography component="li" variant="body2" key={note.code}>
              {t(`move.notes.codes.${note.code}`, note.detail)}
            </Typography>
          ))}
        </Box>
      ),
    });

  return (
    <Box sx={{ borderTop: "1px solid var(--line)" }}>
      <Box sx={{ px: "var(--pad-cell)", pt: "var(--pad-cell)", pb: 1 }}>
        <Typography variant="label" component="p">
          {t("move.handover.next.label")}
        </Typography>
      </Box>
      <Box component="ol" sx={{ m: 0, p: 0, listStyle: "none" }}>
        {steps.map((step, i) => (
          <Box
            component="li"
            key={step.key}
            sx={{
              px: "var(--pad-cell)",
              py: 2.25,
              borderBottom: "1px solid var(--line)",
              "&:last-of-type": { borderBottom: "none" },
              display: "grid",
              gridTemplateColumns: {
                xs: "32px minmax(0, 1fr)",
                sm: "32px minmax(0, 1fr) auto",
              },
              columnGap: { xs: 2, md: 3 },
              rowGap: 1.5,
              alignItems: { xs: "start", sm: "center" },
            }}
          >
            <StepMarker state={i === 0 ? "next" : "later"} index={i + 1} />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h5" component="h3" sx={{ fontSize: 16 }}>
                {t(`move.handover.next.${step.key}.title`)}
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.25 }}>
                {t(`move.handover.next.${step.key}.body`)}
              </Typography>
              {step.children}
            </Box>
            {step.href && (
              <Button
                href={step.href}
                target="_blank"
                rel="noopener"
                variant={i === 0 ? "contained" : "outlined"}
                color={i === 0 ? "primary" : undefined}
                endIcon={<ArrowOutward />}
                sx={{
                  gridColumn: { xs: "2", sm: "auto" },
                  justifySelf: { xs: "start", sm: "end" },
                }}
              >
                {t(`move.handover.next.${step.key}.cta`)}
              </Button>
            )}
          </Box>
        ))}
      </Box>
    </Box>
  );
};

/** Moved: what's in the merchant's store, what the re-check found, and what to do next. */
const HandoverPanel = ({
  report,
  shop,
  notes,
}: {
  report: FullMoveReport;
  shop?: string;
  notes?: MoveSummary["notes"];
}) => {
  const { t } = useTranslation("page");
  return (
    <Box component="section" sx={{ borderBottom: "1px solid var(--line)" }}>
      <SectionHead
        accent
        label={t("move.handover.label")}
        title={
          shop
            ? t("move.handover.title", { shop })
            : t("move.handover.titleNoShop")
        }
        body={t(
          report.theme?.published
            ? "move.handover.bodyPublished"
            : "move.handover.body",
        )}
      />
      <Counts report={report} />
      <Mismatches mismatches={report.mismatches} />
      <NextSteps report={report} shop={shop} notes={notes} />
    </Box>
  );
};

export default HandoverPanel;
