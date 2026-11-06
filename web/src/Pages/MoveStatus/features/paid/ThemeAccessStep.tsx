import { Box, Button, Collapse, TextField, Typography } from "@mui/material";
import { CheckBadge, ErrorLine, HowTo } from "./ui";
import { ExpandLess, ExpandMore } from "@mui/icons-material";
import { FormEvent, useState } from "react";

import ChecklistStep from "./ChecklistStep";
import { PublicMove } from "src/shared/types/move";
import { useMoveStatusContext } from "../../store/Provider";
import { useTranslation } from "react-i18next";

/** Step 3 (optional): a Theme Access password, only if the theme upload asks for it. Collapsed by default. */
const ThemeAccessStep = ({
  move,
  token,
}: {
  move: PublicMove;
  token: string;
}) => {
  const { t } = useTranslation("page");
  const { manager } = useMoveStatusContext();
  const saved = Boolean(move.target?.themeAccess);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password.trim()) return;
    setBusy(true);
    setError(undefined);
    const result = await manager.handleSaveThemeAccess(token, password.trim());
    setBusy(false);
    if (result.ok) {
      setPassword("");
      setOpen(false);
    } else setError(result.error);
  };

  return (
    <ChecklistStep
      index={3}
      state={saved ? "done" : "later"}
      title={t("move.checklist.themeAccess.title")}
      tag={t("move.checklist.onlyIfAsked")}
    >
      {saved && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2 }}>
          <CheckBadge />
          <Typography variant="body2" sx={{ color: "text.primary" }}>
            {t("move.checklist.themeAccess.saved")}
          </Typography>
        </Box>
      )}
      <Button
        variant="text"
        aria-expanded={open}
        aria-controls="theme-access"
        onClick={() => setOpen((v) => !v)}
        endIcon={open ? <ExpandLess /> : <ExpandMore />}
        sx={{
          px: 0,
          py: 0.5,
          "&:hover": {
            transform: "none",
            bgcolor: "transparent",
            textDecoration: "underline",
          },
        }}
      >
        {t(
          saved
            ? "move.checklist.themeAccess.replace"
            : "move.checklist.themeAccess.toggle",
        )}
      </Button>
      <Collapse in={open} id="theme-access">
        <Box
          component="form"
          onSubmit={submit}
          noValidate
          sx={{ pt: 2, display: "grid", gap: 2.5 }}
        >
          <Typography variant="body2" sx={{ maxWidth: 620 }}>
            {t("move.checklist.themeAccess.body")}
          </Typography>
          <HowTo
            steps={
              t("move.checklist.themeAccess.steps", {
                returnObjects: true,
              }) as string[]
            }
          />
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
              label={t("move.checklist.themeAccess.field")}
              placeholder="shptka_…"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="off"
              sx={{ maxWidth: { sm: 380 } }}
            />
            <Button
              type="submit"
              loading={busy}
              disabled={!password.trim()}
              sx={{ flexShrink: 0 }}
            >
              {t("move.checklist.themeAccess.cta")}
            </Button>
          </Box>
          <ErrorLine code={error} />
        </Box>
      </Collapse>
    </ChecklistStep>
  );
};

export default ThemeAccessStep;
