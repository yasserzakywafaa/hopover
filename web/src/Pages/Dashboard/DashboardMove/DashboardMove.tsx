import { Alert, Box, Button, Chip, MenuItem, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ActionButton, DecodeText, ScoreGauge, useMorph } from "@yasserzakywafaa/client-core/web/motion";
import type { MorphLinkState } from "@yasserzakywafaa/client-core/web/motion/grid";

import { AdminMove } from "src/shared/types/admin";
import DangerZoneCard from "../shared/DangerZoneCard";
import END_POINTS from "src/application/shared/endpoints";
import PanelCard from "src/components/shared/PanelCard/PanelCard";
import axios, { withAuth } from "src/application/shared/axiosConfig";
import { day, disconnectedStep, moveName, money, phaseOf, statusKey, when } from "../shared/format";
import { routes } from "src/application/routes";
import { useDashboardSelection } from "src/application/layouts/DashboardLayout/DashboardSelection";

const STEPS = ["reader", "designer", "mover", "checker"] as const;
const TABS = ["overview", "steps", "live", "design", "payment", "metrics", "raw"] as const;
const PLANS = ["starter", "growth", "scale"] as const;

const Screen = ({ id, role, device, after }: { id: string; role: string; device: "desktop" | "mobile"; after?: boolean }) => {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let url = "";
    let active = true;
    axios.get(END_POINTS.ADMIN.SCREEN(id, role, device, after), { ...withAuth, responseType: "blob" })
      .then((response) => {
        url = URL.createObjectURL(response.data);
        if (active) setSrc(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, role, device, after]);
  if (!src) return null;
  return <Box component="img" src={src} alt={`${role} ${device}`} sx={{ width: "100%", border: "1px solid", borderColor: "divider" }} />;
};

const MoveContent = ({ moveId }: { moveId: string }) => {
  const morph = useMorph(routes.dashboard.move(moveId));
  const linkState = useLocation().state as MorphLinkState | null;
  const { t } = useTranslation("dashboard");
  const { setLabel } = useDashboardSelection();
  const [tab, setTab] = useState<(typeof TABS)[number]>("overview");
  const [move, setMove] = useState<AdminMove | null>(null);
  const [statusUrl, setStatusUrl] = useState<string>();
  const [shop, setShop] = useState("");
  const [tier, setTier] = useState<string>(PLANS[0]);
  const [error, setError] = useState("");

  /** False once the page is left: a late answer must not name the next page. */
  const isOpen = useRef(false);

  const load = async () => {
    const { data } = await axios.get<{ move: AdminMove; statusUrl?: string }>(END_POINTS.ADMIN.MOVE(moveId), withAuth);
    if (!isOpen.current) return;
    setMove(data.move);
    setStatusUrl(data.statusUrl);
    setLabel(moveName(data.move));
    if (data.move.archivedAt) setTab("payment");
  };

  useEffect(() => {
    isOpen.current = true;
    load().catch(() => setError(t("moves.notFound")));
    return () => {
      isOpen.current = false;
      setLabel(undefined);
    };
  }, [moveId]);

  /** Resolves with false when it failed, so the button shows no check mark. */
  const act = async (request: Promise<unknown>) => {
    setError("");
    try {
      await request;
      await load();
      return true;
    } catch (err) {
      setError(axios.isAxiosError(err) ? (err.response?.data?.error ?? t("moves.actionFailed")) : t("moves.actionFailed"));
      return false;
    }
  };

  /** Until the move is loaded: the name the list passed along. */
  const renderTitle = (sourceUrl?: string) => (
    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
      <Typography variant="h5" sx={{ width: "fit-content", overflowWrap: "anywhere" }} style={morph("title")}>{sourceUrl}</Typography>
    </Box>
  );

  if (!move)
    return (
      <Stack spacing={2} style={morph("card")}>
        {linkState?.name && renderTitle(linkState.name)}
        <Typography>{error || t("moves.loading")}</Typography>
      </Stack>
    );
  const screens = move.summary?.design?.screens ?? [];
  const archived = Boolean(move.archivedAt);
  const reconnect = disconnectedStep(move);

  return (
    <Stack spacing={2} style={morph("card")}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        {renderTitle(moveName(move))}
        <Chip label={<DecodeText text={t(`status.${statusKey(move)}`)} />} color={reconnect ? "warning" : "default"} />
        {archived ? <Chip label={t("status.archived")} variant="outlined" /> : <Chip label={t(`phase.${phaseOf(move.phase)}`)} variant="outlined" />}
        {statusUrl && <Button href={statusUrl} target="_blank" rel="noreferrer">{t("moves.openStatus")}</Button>}
        {!archived && <ActionButton variant="outlined" onClick={() => act(axios.post(END_POINTS.ADMIN.REBUILD(move._id), {}, withAuth))}>{t("moves.rebuild")}</ActionButton>}
      </Stack>
      {reconnect && <Alert severity="warning">{t("moves.reconnectHelp", { shop: move.target?.shop })}</Alert>}
      {archived && <Alert severity="info">{t("moves.archivedHelp", { date: when(move.archivedAt), until: day(move.personalDataExpiresAt) })}</Alert>}
      {error && <Typography color="error">{error}</Typography>}
      <Tabs value={tab} onChange={(_event, value) => setTab(value)}>
        {TABS.filter((key) => !archived || key === "payment" || key === "raw").map((key) => <Tab key={key} value={key} label={t(`moves.tabs.${key}`)} />)}
      </Tabs>

      {tab === "overview" && (
        <PanelCard title={t("moves.tabs.overview")}>
          <Stack spacing={0.5}>
            <div>{move.email}</div>
            <div>{t("moves.shopify")}: {move.shopify?.storeDomain ?? "—"} / {move.shopify?.previewPassword ?? "—"}</div>
            <div>{t("moves.target")}: {move.target?.shop ?? "—"} ({move.target?.via ?? "—"})</div>
            <div>{t("moves.productSource")}: {move.productSource?.kind ?? "—"} ({move.productSource?.productsInSource ?? "—"})</div>
            <div>{t("moves.found")}: {JSON.stringify(move.summary?.found ?? {})}</div>
            <div>{when(move.createdAt)} → {when(move.updatedAt)}</div>
          </Stack>
        </PanelCard>
      )}

      {tab === "steps" && (
        <Stack spacing={1}>
          {STEPS.map((step) => {
            const info = move.steps?.[step];
            return (
              <PanelCard key={step} title={t(`steps.${step}`)}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Chip size="small" color={reconnect === step ? "warning" : "default"} label={info ? t(reconnect === step ? "status.store_disconnected" : `stepStatus.${info.status}`) : "—"} />
                  <span>{t("moves.attempts")}: {info?.attempts ?? 0}</span>
                  {info?.progress && <span>{info.progress.done}/{info.progress.total} {info.progress.label}</span>}
                  {(info?.status === "failed" || info?.status === "blocked") && (
                    <ActionButton size="small" onClick={() => act(axios.post(END_POINTS.ADMIN.RETRY_STEP(move._id, step), {}, withAuth))}>{t("moves.retry")}</ActionButton>
                  )}
                </Stack>
                {info?.error && <Typography color="error" variant="body2">{info.error}</Typography>}
              </PanelCard>
            );
          })}
        </Stack>
      )}

      {tab === "live" && (
        <PanelCard title={t("moves.tabs.live")} isEmpty={!move.summary?.live?.length} emptyState={{ message: t("moves.noLive") }}>
          <Stack spacing={0.5}>
            {move.summary?.live?.map((item, index) => <div key={index}>{when(item.at)} {item.label ?? item.text}</div>)}
          </Stack>
        </PanelCard>
      )}

      {tab === "design" && (
        <Stack spacing={2}>
          <PanelCard title={t("moves.fidelity")}>
            {move.summary?.fidelity ? (
              <ScoreGauge value={move.summary.fidelity.score} label={t("moves.fidelity")} sx={{ mb: 2 }} />
            ) : (
              <Typography variant="h4">—</Typography>
            )}
            {move.summary?.fidelity?.checks?.map((check) => <div key={check.key}>{check.ok ? "✓" : "✗"} {check.key}: {check.detail}</div>)}
          </PanelCard>
          {screens.map((role) => (
            <PanelCard key={role} title={role}>
              <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
                <Screen id={move._id} role={role} device="desktop" />
                <Screen id={move._id} role={role} device="desktop" after />
              </Box>
            </PanelCard>
          ))}
        </Stack>
      )}

      {tab === "payment" && (
        <Stack spacing={2}>
          <PanelCard title={t("moves.tabs.payment")}>
            {move.payment
              ? [move.payment.tier, money(move.payment.amountTotal, move.payment.currency), t(`payment.${move.payment.status}`), t(`paidVia.${move.payment.via}`), when(move.payment.paidAt)].join(" · ")
              : t("moves.unpaid")}
          </PanelCard>
          {!archived && <DangerZoneCard title={t("moves.danger")}>
            <TextField select size="small" label={t("moves.tier")} value={tier} onChange={(event) => setTier(event.target.value)}>
              {PLANS.map((plan) => <MenuItem key={plan} value={plan}>{plan}</MenuItem>)}
            </TextField>
            <ActionButton color="error" variant="outlined" onClick={() => act(axios.post(END_POINTS.ADMIN.MARK_PAID(move._id), { tier }, withAuth))}>{t("moves.markPaid")}</ActionButton>
            <TextField size="small" label={t("moves.devStore")} value={shop} onChange={(event) => setShop(event.target.value)} />
            <ActionButton color="error" variant="outlined" onClick={() => act(axios.post(END_POINTS.ADMIN.CONNECT_DEV_STORE(move._id), { shop }, withAuth))}>{t("moves.connectDevStore")}</ActionButton>
          </DangerZoneCard>}
        </Stack>
      )}

      {tab === "metrics" && (
        <PanelCard title={t("moves.tabs.metrics")}>
          <div>{t("moves.modelCost")}: {move.metrics?.modelCostUsd ?? 0}</div>
          <div>{t("moves.humanMinutes")}: {move.metrics?.humanMinutes ?? 0}</div>
          <pre>{JSON.stringify(move.metrics?.minutesPerStep ?? {}, null, 2)}</pre>
        </PanelCard>
      )}

      {tab === "raw" && <Box component="pre" sx={{ fontFamily: "var(--font-mono, monospace)", overflow: "auto" }}>{JSON.stringify(move, null, 2)}</Box>}
    </Stack>
  );
};

/** Keyed: another move starts from an empty page, never from the last one's data. */
const DashboardMovePage = () => {
  const { moveId = "" } = useParams();
  return <MoveContent key={moveId} moveId={moveId} />;
};

export default DashboardMovePage;
