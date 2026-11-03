import { Alert, Box, Button, Checkbox, FormControlLabel, FormHelperText, TextField, Typography } from "@mui/material";

import { ArrowForward } from "@mui/icons-material";
import { PREVIEW_SECTION_ID } from "src/components/shared/ApplicationBar/ApplicationBar";
import { trackEvent } from "src/shared/utils/ga4";
import { useFeaturesContext } from "../store/Provider";
import { useRef } from "react";
import { useTranslation } from "react-i18next";

/** The URL box: the one thing the landing page asks for. */
const StartMoveForm = ({ idSuffix = "" }: { idSuffix?: string }) => {
  const { t } = useTranslation("page");
  const {
    store: { state, updateForm },
    manager: { handleSubmitStartMove },
  } = useFeaturesContext();
  const { form, errors, isSubmitting } = state;

  const started = useRef(false);
  // First interaction with the form: someone is filling it in.
  const markStarted = (field: string) => {
    if (started.current) return;
    started.current = true;
    trackEvent("preview_form_start", { field });
  };

  const errorText = (key?: string) => (key ? t(`features.form.errors.${key}`) : undefined);

  return (
    <Box
      component="form"
      id={idSuffix ? undefined : PREVIEW_SECTION_ID}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        handleSubmitStartMove();
      }}
      sx={{ display: "flex", flexDirection: "column", gap: 3 }}
    >
      <Typography variant="label" component="h2">
        {t("features.form.label")}
      </Typography>

      <TextField
        id={`move-url${idSuffix}`}
        label={t("features.form.urlLabel")}
        placeholder={t("features.form.urlPlaceholder")}
        value={form.sourceUrl}
        onChange={(event) => updateForm("sourceUrl", event.target.value)}
        onFocus={() => markStarted("url")}
        error={!!errors.sourceUrl}
        helperText={errorText(errors.sourceUrl)}
        required
        slotProps={{ htmlInput: { inputMode: "url", autoComplete: "url", spellCheck: false } }}
      />

      <TextField
        id={`move-email${idSuffix}`}
        type="email"
        label={t("features.form.emailLabel")}
        placeholder={t("features.form.emailPlaceholder")}
        value={form.email}
        onChange={(event) => updateForm("email", event.target.value)}
        onFocus={() => markStarted("email")}
        error={!!errors.email}
        helperText={errorText(errors.email)}
        required
        slotProps={{ htmlInput: { autoComplete: "email" } }}
      />

      <Box>
        <FormControlLabel
          control={
            <Checkbox
              checked={form.ownsSite}
              onChange={(event) => updateForm("ownsSite", event.target.checked)}
              sx={{ alignSelf: "flex-start", mt: -0.75 }}
            />
          }
          label={<Typography variant="body2">{t("features.form.ownsSite")}</Typography>}
          sx={{ alignItems: "flex-start", mr: 0 }}
        />
        {errors.ownsSite && <FormHelperText error>{errorText(errors.ownsSite)}</FormHelperText>}
      </Box>

      {errors.form && (
        <Alert severity="error" variant="outlined">
          {errorText(errors.form)}
        </Alert>
      )}

      <Button
        type="submit"
        color="primary"
        size="large"
        disabled={isSubmitting}
        endIcon={<ArrowForward />}
        sx={{ width: "100%", justifyContent: "space-between", py: 1.5 }}
      >
        {isSubmitting ? t("features.form.submitting") : t("features.form.submit")}
      </Button>

      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {t("features.form.note")}
      </Typography>
    </Box>
  );
};

export default StartMoveForm;
