import { Box, Chip, FormControlLabel, MenuItem, Stack, Switch, TextField, Typography } from "@mui/material";
import { DataGrid, GridColDef, GridPaginationModel } from "@mui/x-data-grid";
import { useEffect } from "react";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";
import { AnimatedNumber } from "@yasserzakywafaa/client-core/web/motion";
import { createMorphRow, useMorphNavigate } from "@yasserzakywafaa/client-core/web/motion/grid";

import { AdminMove } from "src/shared/types/admin";
import { LIVE_LIST_INTERVAL_MS } from "src/shared/live/intervals";
import StatCard from "src/components/shared/StatCard/StatCard";
import { dataGridStyle } from "src/application/shared/themes";
import { moveName, money, phaseOf, statusKey, when } from "../shared/format";
import NameLink from "../shared/NameLink";
import { routes } from "src/application/routes";
import { useLiveRefresh } from "src/shared/live/useLiveRefresh";
import { MovesProvider, useMovesContext } from "./store/Provider";

const STATUSES = ["running", "preview_ready", "needs_person", "failed", "moving", "moved"] as const;

const currentStep = (move: AdminMove) =>
  Object.entries(move.steps ?? {}).find(([, step]) => step.status === "running" || step.status === "blocked" || step.status === "failed")?.[0]
  ?? "—";

/** The grid's row: it grows into the move's page. */
const MoveRow = createMorphRow(routes.dashboard.move);

const MovesContent = () => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const navigate = useMorphNavigate();
  const { store: { state, setFilters, setPage }, manager: { load } } = useMovesContext();

  useEffect(() => { load().catch(() => undefined); }, [state.filters, state.paging.pageNumber, state.paging.pageSize]);
  useLiveRefresh({ intervalMs: LIVE_LIST_INTERVAL_MS, refresh: () => load(true) });

  const columns: GridColDef<AdminMove>[] = [
    { field: "createdAt", headerName: t("moves.created"), width: 170, valueFormatter: (value) => when(String(value ?? "")) },
    { field: "email", headerName: t("moves.email"), flex: 1, minWidth: 180, valueFormatter: (value) => value ?? "—" },
    { field: "sourceUrl", headerName: t("moves.source"), flex: 1, minWidth: 180, renderCell: ({ row, tabIndex }) => <NameLink to={routes.dashboard.move(row._id)} name={moveName(row)} tabIndex={tabIndex} /> },
    { field: "phase", headerName: t("moves.phase"), width: 110, valueGetter: (_value, row) => (row.archivedAt ? "—" : t(`phase.${phaseOf(row.phase)}`)) },
    { field: "tier", headerName: t("moves.tier"), width: 110 },
    { field: "status", headerName: t("moves.status"), width: 250, renderCell: ({ row }) => (
      <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", height: "100%" }}>
        <Chip size="small" color={statusKey(row) === "store_disconnected" ? "warning" : "default"} label={t(`status.${statusKey(row)}`)} />
        {row.archivedAt && <Chip size="small" variant="outlined" label={t("status.archived")} />}
      </Stack>
    ) },
    { field: "step", headerName: t("moves.step"), width: 120, valueGetter: (_value, row) => currentStep(row) },
    { field: "payment", headerName: t("moves.payment"), width: 140, valueGetter: (_value, row) => row.payment ? `${money(row.payment.amountTotal, row.payment.currency)} ${t(`payment.${row.payment.status}`)}` : "—" },
    { field: "cost", headerName: t("moves.modelCost"), width: 110, valueGetter: (_value, row) => row.metrics?.modelCostUsd?.toFixed(3) ?? "—" },
  ];

  const onPagination = (model: GridPaginationModel) => setPage(model.page + 1, model.pageSize);

  return (
    <Stack spacing={2}>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 1.5 }}>
        {STATUSES.map((status) => (
          <StatCard key={status} label={t(`status.${status}`)} value={<AnimatedNumber value={state.counts[status]} animateOnMount />} onClick={() => setFilters({ status })} />
        ))}
      </Box>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1}>
        <TextField size="small" label={t("moves.search")} value={state.filters.search} onChange={(event) => setFilters({ search: event.target.value })} />
        <TextField size="small" select label={t("moves.status")} value={state.filters.status} onChange={(event) => setFilters({ status: event.target.value })} sx={{ minWidth: 140 }}>
          <MenuItem value="">{t("moves.any")}</MenuItem>
          {STATUSES.map((status) => <MenuItem key={status} value={status}>{t(`status.${status}`)}</MenuItem>)}
        </TextField>
        <TextField size="small" select label={t("moves.phase")} value={state.filters.phase} onChange={(event) => setFilters({ phase: event.target.value })} sx={{ minWidth: 130 }}>
          <MenuItem value="">{t("moves.any")}</MenuItem>
          <MenuItem value="preview">{t("phase.preview")}</MenuItem>
          <MenuItem value="full">{t("phase.full")}</MenuItem>
        </TextField>
        <TextField size="small" select label={t("moves.tier")} value={state.filters.tier} onChange={(event) => setFilters({ tier: event.target.value })} sx={{ minWidth: 130 }}>
          <MenuItem value="">{t("moves.any")}</MenuItem>
          {["preview", "starter", "growth", "scale", "switch", "standard"].map((tier) => <MenuItem key={tier} value={tier}>{tier}</MenuItem>)}
        </TextField>
        <TextField size="small" select label={t("moves.payment")} value={state.filters.paid ? "yes" : ""} onChange={(event) => setFilters({ paid: event.target.value === "yes" })} sx={{ minWidth: 120 }}>
          <MenuItem value="">{t("moves.any")}</MenuItem>
          <MenuItem value="yes">{t("moves.paidOnly")}</MenuItem>
        </TextField>
        <TextField size="small" type="date" label={t("moves.from")} value={state.filters.from} onChange={(event) => setFilters({ from: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label={t("moves.to")} value={state.filters.to} onChange={(event) => setFilters({ to: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
      </Stack>
      {state.archivedCount > 0 && (
        <FormControlLabel
          sx={{ ml: 0, alignSelf: "flex-start" }}
          control={<Switch checked={state.filters.archived} onChange={(event) => setFilters({ archived: event.target.checked })} />}
          label={<Typography variant="body2">{t("moves.showArchived", { count: state.archivedCount })}</Typography>}
        />
      )}
      <DataGrid
        rows={state.rows}
        columns={columns}
        getRowId={(row) => row._id}
        loading={state.isLoading}
        paginationMode="server"
        rowCount={state.paging.totalCount ?? 0}
        paginationModel={{ page: (state.paging.pageNumber ?? 1) - 1, pageSize: state.paging.pageSize ?? 20 }}
        onPaginationModelChange={onPagination}
        pageSizeOptions={[10, 20, 50, 100]}
        onRowClick={(params) => navigate(routes.dashboard.move(params.row._id), { name: moveName(params.row) })}
        slots={{ row: MoveRow }}
        sx={dataGridStyle(theme)}
        autoHeight
        disableRowSelectionOnClick
      />
    </Stack>
  );
};

const DashboardMovesPage = () => (
  <MovesProvider>
    <MovesContent />
  </MovesProvider>
);

export default DashboardMovesPage;
