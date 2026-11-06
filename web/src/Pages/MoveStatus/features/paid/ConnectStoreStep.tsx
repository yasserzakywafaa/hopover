import { ArrowForward, ArrowOutward } from "@mui/icons-material";
import { Box, Button, Link, TextField, Typography } from "@mui/material";
import { CheckBadge, ErrorLine, StepState, mono } from "./ui";
import { FormEvent, useState } from "react";
import { SHOPIFY_TRIAL_URL, normaliseShop } from "./helpers";

import ChecklistStep from "./ChecklistStep";
import END_POINTS from "src/application/shared/endpoints";
import { PublicMove } from "src/shared/types/move";
import { useTranslation } from "react-i18next";

/** Shop name → full-page navigation to the Shopify app install (OAuth); back with ?connected=1. */
const ConnectForm = ({
  token,
  initial,
}: {
  token: string;
  initial?: string;
}) => {
  const { t } = useTranslation("page");
  const [value, setValue] = useState(initial ?? "");
  const [error, setError] = useState<string>();
  const [leaving, setLeaving] = useState(false);
  const shop = normaliseShop(value);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!shop) {
      setError("invalid_shop");
      return;
    }
    setLeaving(true);
    window.location.assign(END_POINTS.SHOPIFY.INSTALL(token, shop));
  };

  return (
    <Box component="form" onSubmit={submit} noValidate>
      {/* Phone: field, hint, button. Wider: field and button on one line, hint under the field. */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            sm: "minmax(0, 380px) max-content",
          },
          justifyContent: "start",
          columnGap: 2,
          alignItems: "end",
        }}
      >
        <TextField
          label={t("move.checklist.connect.field")}
          placeholder={t("move.checklist.connect.placeholder")}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(undefined);
          }}
          autoComplete="off"
          slotProps={{
            htmlInput: {
              autoCapitalize: "none",
              spellCheck: false,
              "aria-describedby": "shop-hint",
            },
          }}
        />
        <Button
          type="submit"
          loading={leaving}
          loadingPosition="end"
          endIcon={<ArrowForward />}
          sx={{
            order: { xs: 2, sm: 1 },
            mt: { xs: 2, sm: 0 },
            justifyContent: "space-between",
          }}
        >
          {t("move.checklist.connect.cta")}
        </Button>
        <Typography
          id="shop-hint"
          sx={{
            ...mono,
            order: { xs: 1, sm: 2 },
            mt: 1,
            fontSize: 11,
            color: "text.secondary",
            overflowWrap: "anywhere",
          }}
        >
          {shop ? `→ ${shop}` : t("move.checklist.connect.hint")}
        </Typography>
      </Box>
      <ErrorLine code={error} />
    </Box>
  );
};

/** Step 1: connect the merchant's own Shopify store. */
const ConnectStoreStep = ({
  move,
  token,
  state,
}: {
  move: PublicMove;
  token: string;
  state: StepState;
}) => {
  const { t } = useTranslation("page");
  const [changing, setChanging] = useState(false);
  const connected = move.target?.connectedAt ? move.target.shop : undefined;

  return (
    <ChecklistStep
      index={1}
      state={state}
      title={t("move.checklist.connect.title")}
      body={connected ? undefined : t("move.checklist.connect.body")}
    >
      {connected && !changing ? (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.5,
            flexWrap: "wrap",
          }}
        >
          <CheckBadge />
          <Typography
            sx={{
              fontFamily: "'Geist Mono', monospace",
              color: "text.primary",
              fontSize: 15,
              overflowWrap: "anywhere",
              minWidth: 0,
            }}
          >
            {connected}
          </Typography>
          <Typography variant="label" sx={{ fontSize: 11 }}>
            {t("move.checklist.connect.connected")}
          </Typography>
          <Button
            variant="text"
            size="small"
            onClick={() => setChanging(true)}
            sx={{
              ml: { sm: "auto" },
              px: 0,
              textDecoration: "underline",
              textUnderlineOffset: 3,
            }}
          >
            {t("move.checklist.connect.change")}
          </Button>
        </Box>
      ) : (
        <>
          <ConnectForm token={token} initial={move.target?.shop} />
          <Typography variant="body2" sx={{ mt: 2.5 }}>
            {t("move.checklist.connect.noStore")}{" "}
            <Link
              href={SHOPIFY_TRIAL_URL}
              target="_blank"
              rel="noopener"
              underline="always"
              sx={{
                color: "text.primary",
                display: "inline-flex",
                alignItems: "center",
                gap: 0.5,
              }}
            >
              {t("move.checklist.connect.trial")}
              <ArrowOutward sx={{ fontSize: 14 }} />
            </Link>
          </Typography>
        </>
      )}
    </ChecklistStep>
  );
};

export default ConnectStoreStep;
