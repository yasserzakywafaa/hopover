import { Box, Chip, Stack } from "@mui/material";
import { DataGrid, GridColDef } from "@mui/x-data-grid";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";
import { AnimatedNumber } from "@yasserzakywafaa/client-core/web/motion";

import { PreviewStoreRow } from "src/shared/types/admin";
import { LIVE_LIST_INTERVAL_MS } from "src/shared/live/intervals";
import END_POINTS from "src/application/shared/endpoints";
import PanelCard from "src/components/shared/PanelCard/PanelCard";
import StatCard from "src/components/shared/StatCard/StatCard";
import axios, { withAuth } from "src/application/shared/axiosConfig";
import { dataGridStyle } from "src/application/shared/themes";
import { when } from "../shared/format";
import { routes } from "src/application/routes";
import { useLiveRefresh } from "src/shared/live/useLiveRefresh";

const DashboardPreviewStoresPage = () => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const navigate = useNavigate();
  const [ready, setReady] = useState(0);
  const [total, setTotal] = useState(0);
  const [stores, setStores] = useState<PreviewStoreRow[]>([]);

  const load = async () => {
    const { data } = await axios.get<{ ready: number; total: number; stores: PreviewStoreRow[] }>(END_POINTS.ADMIN.STORES, withAuth);
    setReady(data.ready);
    setTotal(data.total);
    setStores(data.stores);
  };

  useEffect(() => { load().catch(() => undefined); }, []);
  useLiveRefresh({ intervalMs: LIVE_LIST_INTERVAL_MS, refresh: () => load() });

  const columns: GridColDef<PreviewStoreRow>[] = [
    { field: "shop", headerName: t("stores.shop"), flex: 1, minWidth: 220 },
    { field: "ready", headerName: t("stores.ready"), width: 110, renderCell: ({ value }) => <Chip size="small" color={value ? "success" : "default"} label={value ? t("stores.yes") : t("stores.no")} /> },
    { field: "app", headerName: t("stores.app"), width: 160, valueGetter: (_value, row) => row.app?.error || (row.app?.missing?.join(", ") ?? (row.app?.ok ? t("stores.yes") : "—")) },
    { field: "themeAccess", headerName: t("stores.themeAccess"), width: 130, valueFormatter: (value) => (value ? t("stores.yes") : t("stores.no")) },
    { field: "storefrontPassword", headerName: t("stores.password"), width: 130, valueFormatter: (value) => (value ? t("stores.yes") : t("stores.no")) },
    { field: "moveId", headerName: t("stores.move"), width: 140 },
    { field: "busy", headerName: t("stores.busy"), width: 100, valueFormatter: (value) => (value ? t("stores.yes") : t("stores.no")) },
    { field: "leasedAt", headerName: t("stores.leased"), width: 180, valueFormatter: (value) => when(value ? String(value) : undefined) },
  ];

  return (
    <Stack spacing={2}>
      {/* The card fills its parent: its own box keeps it from filling the page. */}
      <Box><StatCard label={t("stores.ready")} value={<><AnimatedNumber value={ready} animateOnMount />/<AnimatedNumber value={total} animateOnMount /></>} /></Box>
      <PanelCard title={t("sidebar.stores")}>
        <DataGrid
          rows={stores}
          columns={columns}
          getRowId={(row) => row.shop}
          autoHeight
          hideFooter
          disableRowSelectionOnClick
          onRowClick={(params) => { if (params.row.moveId) navigate(routes.dashboard.move(params.row.moveId)); }}
          sx={dataGridStyle(theme)}
        />
      </PanelCard>
    </Stack>
  );
};

export default DashboardPreviewStoresPage;
