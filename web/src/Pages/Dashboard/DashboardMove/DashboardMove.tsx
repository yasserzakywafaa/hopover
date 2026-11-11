import { Box, Button, Chip, MenuItem, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { AdminMove } from "src/shared/types/admin";
import DangerZoneCard from "../shared/DangerZoneCard";
import END_POINTS from "src/application/shared/endpoints";
import PanelCard from "src/components/shared/PanelCard/PanelCard";
import axios, { withAuth } from "src/application/shared/axiosConfig";
import { money, phaseOf, when } from "../shared/format";
import { useDashboardSelection } from "src/application/layouts/DashboardLayout/DashboardSelection";

const STEPS = ["reader", "designer", "mover", "checker"] as const;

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

const MoveContent = () => {
  const { moveId = "" } = useParams();
  const { t } = useTranslation("dashboard");
  const { setLabel } = useDashboardSelection();
  const [tab, setTab] = useState(0);
  const [move, setMove] = useState<AdminMove | null>(null);
  const [statusUrl, setStatusUrl] = useState<string>();
  const [shop, setShop] = useState("");
  const [tier, setTier] = useState("switch");
  const [error, setError] = useState("");

  const load = async () => {
    const { data } = await axios.get<{ move: AdminMove; statusUrl?: string }>(END_POINTS.ADMIN.MOVE(moveId), withAuth);
    setMove(data.move);
    setStatusUrl(data.statusUrl);
    setLabel(data.move.sourceUrl);
  };

  useEffect(() => {
    load().catch(() => setError(t("moves.notFound")));
    return () => setLabel(undefined);
  }, [moveId]);

  const act = async (request: Promise<unknown>) => {
    setError("");
    try {
      await request;
      await load();
    } catch (err) {
      setError(axios.isAxiosError(err) ? (err.response?.data?.error ?? t("moves.actionFailed")) : t("moves.actionFailed"));
    }
  };

  if (!move) return <Typography>{error || t("moves.loading")}</Typography>;
  const screens = move.summary?.design?.screens ?? [];

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Typography variant="h5" sx={{ flexGrow: 1 }}>{move.sourceUrl}</Typography>
        <Chip label={t(`status.${move.status}`)} />
        <Chip label={t(`phase.${phaseOf(move.phase)}`)} variant="outlined" />
        {statusUrl && <Button href={statusUrl} target="_blank" rel="noreferrer">{t("moves.openStatus")}</Button>}
        <Button variant="outlined" onClick={() => act(axios.post(END_POINTS.ADMIN.REBUILD(move._id), {}, withAuth))}>{t("moves.rebuild")}</Button>
      </Stack>
      {error && <Typography color="error">{error}</Typography>}
      <Tabs value={tab} onChange={(_event, value) => setTab(value)}>
        {["overview", "steps", "live", "design", "payment", "metrics", "raw"].map((key) => <Tab key={key} label={t(`moves.tabs.${key}`)} />)}
      </Tabs>

      {tab === 0 && (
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

      {tab === 1 && (
        <Stack spacing={1}>
          {STEPS.map((step) => {
            const info = move.steps?.[step];
            return (
              <PanelCard key={step} title={t(`steps.${step}`)}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Chip size="small" label={info?.status ?? "—"} />
                  <span>{t("moves.attempts")}: {info?.attempts ?? 0}</span>
                  {info?.progress && <span>{info.progress.done}/{info.progress.total} {info.progress.label}</span>}
                  {(info?.status === "failed" || info?.status === "blocked") && (
                    <Button size="small" onClick={() => act(axios.post(END_POINTS.ADMIN.RETRY_STEP(move._id, step), {}, withAuth))}>{t("moves.retry")}</Button>
                  )}
                </Stack>
                {info?.error && <Typography color="error" variant="body2">{info.error}</Typography>}
              </PanelCard>
            );
          })}
        </Stack>
      )}

      {tab === 2 && (
        <PanelCard title={t("moves.tabs.live")} isEmpty={!move.summary?.live?.length} emptyState={{ message: t("moves.noLive") }}>
          <Stack spacing={0.5}>
            {move.summary?.live?.map((item, index) => <div key={index}>{when(item.at)} {item.label ?? item.text}</div>)}
          </Stack>
        </PanelCard>
      )}

      {tab === 3 && (
        <Stack spacing={2}>
          <PanelCard title={t("moves.fidelity")}>
            <Typography variant="h4">{move.summary?.fidelity?.score ?? "—"}</Typography>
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

      {tab === 4 && (
        <Stack spacing={2}>
          <PanelCard title={t("moves.tabs.payment")}>
            {move.payment ? `${money(move.payment.amountTotal, move.payment.currency)} · ${move.payment.status} · ${move.payment.via} · ${when(move.payment.paidAt)}` : t("moves.unpaid")}
          </PanelCard>
          <DangerZoneCard title={t("moves.danger")}>
            <TextField select size="small" label={t("moves.tier")} value={tier} onChange={(event) => setTier(event.target.value)}>
              <MenuItem value="switch">switch</MenuItem>
              <MenuItem value="standard">standard</MenuItem>
            </TextField>
            <Button color="error" variant="outlined" onClick={() => act(axios.post(END_POINTS.ADMIN.MARK_PAID(move._id), { tier }, withAuth))}>{t("moves.markPaid")}</Button>
            <TextField size="small" label={t("moves.devStore")} value={shop} onChange={(event) => setShop(event.target.value)} />
            <Button color="error" variant="outlined" onClick={() => act(axios.post(END_POINTS.ADMIN.CONNECT_DEV_STORE(move._id), { shop }, withAuth))}>{t("moves.connectDevStore")}</Button>
          </DangerZoneCard>
        </Stack>
      )}

      {tab === 5 && (
        <PanelCard title={t("moves.tabs.metrics")}>
          <div>{t("moves.modelCost")}: {move.metrics?.modelCostUsd ?? 0}</div>
          <div>{t("moves.humanMinutes")}: {move.metrics?.humanMinutes ?? 0}</div>
          <pre>{JSON.stringify(move.metrics?.minutesPerStep ?? {}, null, 2)}</pre>
        </PanelCard>
      )}

      {tab === 6 && <Box component="pre" sx={{ fontFamily: "var(--font-mono, monospace)", overflow: "auto" }}>{JSON.stringify(move, null, 2)}</Box>}
    </Stack>
  );
};

const DashboardMovePage = () => <MoveContent />;

export default DashboardMovePage;
