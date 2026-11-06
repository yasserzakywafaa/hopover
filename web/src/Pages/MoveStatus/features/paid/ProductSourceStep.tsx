import { Box, Button, ButtonBase, TextField, Typography } from "@mui/material";
import { ChangeEvent, FormEvent, useState } from "react";
import { CheckBadge, ErrorLine, HowTo, StepState, mono } from "./ui";
import { ProductSource, PublicMove } from "src/shared/types/move";

import ChecklistStep from "./ChecklistStep";
import { UploadFileOutlined } from "@mui/icons-material";
import { useMoveStatusContext } from "../../store/Provider";
import { useTranslation } from "react-i18next";

const OPTIONS: ProductSource[] = ["api", "csv", "public"];

/** Segmented choice: three square cells on a hairline grid, the chosen one marked red. */
const SourcePicker = ({
  value,
  onChange,
}: {
  value: ProductSource;
  onChange: (kind: ProductSource) => void;
}) => {
  const { t } = useTranslation("page");
  return (
    <Box
      role="radiogroup"
      aria-label={t("move.checklist.source.title")}
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
        gap: "1px",
        bgcolor: "var(--line)",
        border: "1px solid var(--line)",
      }}
    >
      {OPTIONS.map((kind) => {
        const selected = kind === value;
        return (
          <ButtonBase
            key={kind}
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(kind)}
            sx={{
              display: "block",
              textAlign: "left",
              p: 2,
              bgcolor: selected ? "var(--surface-panel)" : "var(--surface)",
              boxShadow: selected ? "inset 0 3px 0 var(--red)" : "none",
              transition: "background-color .2s",
              "&:hover": { bgcolor: "var(--surface-hover)" },
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
              <Box
                aria-hidden
                sx={{
                  width: 12,
                  height: 12,
                  flexShrink: 0,
                  border: "1px solid",
                  borderColor: selected ? "var(--red)" : "text.disabled",
                  bgcolor: selected ? "var(--red)" : "transparent",
                }}
              />
              <Typography
                sx={{
                  color: "text.primary",
                  fontWeight: 500,
                  fontSize: 15,
                  lineHeight: 1.3,
                }}
              >
                {t(`move.checklist.source.${kind}.name`)}
              </Typography>
            </Box>
            <Typography
              variant="body2"
              sx={{ mt: 0.5, pl: "22px", fontSize: 13 }}
            >
              {t(`move.checklist.source.${kind}.short`)}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
};

const ApiKeyForm = ({ token }: { token: string }) => {
  const { t } = useTranslation("page");
  const { manager } = useMoveStatusContext();
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!apiKey.trim()) return;
    setBusy(true);
    setError(undefined);
    const result = await manager.handleSaveApiKey(token, apiKey.trim());
    setBusy(false);
    if (result.ok) setApiKey("");
    else setError(result.error);
  };

  return (
    <Box
      component="form"
      onSubmit={submit}
      noValidate
      sx={{ display: "grid", gap: 2.5 }}
    >
      <HowTo
        steps={
          t("move.checklist.source.api.steps", {
            returnObjects: true,
          }) as string[]
        }
      />
      <Typography sx={{ ...mono, fontSize: 11, color: "text.secondary" }}>
        {t("move.checklist.source.api.plan")}
      </Typography>
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          alignItems: { xs: "stretch", sm: "flex-end" },
          gap: 2,
        }}
      >
        <TextField
          type="password"
          label={t("move.checklist.source.api.field")}
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          autoComplete="off"
          sx={{ maxWidth: { sm: 380 } }}
        />
        <Button
          type="submit"
          loading={busy}
          disabled={!apiKey.trim()}
          sx={{ flexShrink: 0 }}
        >
          {t("move.checklist.source.api.cta")}
        </Button>
      </Box>
      <ErrorLine code={error} />
    </Box>
  );
};

const CsvForm = ({ token }: { token: string }) => {
  const { t } = useTranslation("page");
  const { manager } = useMoveStatusContext();
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState<string>();
  const [error, setError] = useState<string>();

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setFileName(file.name);
    setBusy(true);
    setError(undefined);
    const result = await manager.handleUploadCsv(token, file);
    setBusy(false);
    if (!result.ok) setError(result.error);
  };

  return (
    <Box sx={{ display: "grid", gap: 2.5 }}>
      <HowTo
        steps={
          t("move.checklist.source.csv.steps", {
            returnObjects: true,
          }) as string[]
        }
      />
      <Box
        sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}
      >
        <Button
          component="label"
          variant="outlined"
          loading={busy}
          startIcon={<UploadFileOutlined />}
        >
          {t("move.checklist.source.csv.cta")}
          <input hidden type="file" accept=".csv,text/csv" onChange={upload} />
        </Button>
        {fileName && (
          <Typography
            sx={{
              fontFamily: "'Geist Mono', monospace",
              fontSize: 13,
              color: "text.secondary",
              overflowWrap: "anywhere",
              minWidth: 0,
            }}
          >
            {fileName}
          </Typography>
        )}
      </Box>
      <ErrorLine code={error} />
    </Box>
  );
};

/** What the saved source reported: "48 products found, 3 hidden". */
const SourceResult = ({
  source,
}: {
  source: NonNullable<PublicMove["productSource"]>;
}) => {
  const { t } = useTranslation("page");
  if (source.kind === "public" || source.productsInSource === undefined)
    return null;
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        flexWrap: "wrap",
        mb: 2.5,
      }}
    >
      <CheckBadge />
      <Typography
        variant="body2"
        sx={{ color: "text.primary", fontWeight: 500 }}
      >
        {t("move.checklist.source.result", {
          count: source.productsInSource,
          n: source.productsInSource.toLocaleString(),
          hidden: (source.hiddenProducts ?? 0).toLocaleString(),
        })}
      </Typography>
      <Typography variant="label" sx={{ fontSize: 11 }}>
        {t(`move.checklist.source.from.${source.kind}`)}
      </Typography>
    </Box>
  );
};

/** Step 2: where the full move reads products from (API key, CSV, or the public site). */
const ProductSourceStep = ({
  move,
  token,
  state,
}: {
  move: PublicMove;
  token: string;
  state: StepState;
}) => {
  const { t } = useTranslation("page");
  const saved = move.productSource;
  const [kind, setKind] = useState<ProductSource>(saved?.kind ?? "public");

  return (
    <ChecklistStep
      index={2}
      state={state}
      title={t("move.checklist.source.title")}
      tag={t("move.checklist.recommended")}
      body={t("move.checklist.source.body")}
    >
      {saved && <SourceResult source={saved} />}
      <SourcePicker value={kind} onChange={setKind} />
      <Box sx={{ mt: 2.5 }}>
        {kind === "api" && <ApiKeyForm token={token} />}
        {kind === "csv" && <CsvForm token={token} />}
        {kind === "public" && (
          <Typography variant="body2" sx={{ maxWidth: 620 }}>
            {t("move.checklist.source.public.body")}
          </Typography>
        )}
      </Box>
    </ChecklistStep>
  );
};

export default ProductSourceStep;
