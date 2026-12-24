import { Chip, MenuItem, Stack, TextField } from "@mui/material";
import { DataGrid, GridColDef, GridPaginationModel } from "@mui/x-data-grid";
import { useEffect, useState } from "react";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";
import { useMorphNavigate } from "@yasserzakywafaa/client-core/web/motion/grid";

import { AdminJob } from "src/shared/types/admin";
import { LIVE_LIST_INTERVAL_MS } from "src/shared/live/intervals";
import { PagingInfo } from "src/shared/types/types";
import END_POINTS from "src/application/shared/endpoints";
import axios, { withAuth } from "src/application/shared/axiosConfig";
import { dataGridStyle } from "src/application/shared/themes";
import { when } from "../shared/format";
import { routes } from "src/application/routes";
import { useLiveRefresh } from "src/shared/live/useLiveRefresh";

const STATES = ["running", "failed", "scheduled", "completed"] as const;

const DashboardJobsPage = () => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const navigate = useMorphNavigate();
  const [state, setState] = useState("");
  const [name, setName] = useState("");
  const [rows, setRows] = useState<AdminJob[]>([]);
  const [paging, setPaging] = useState<PagingInfo>({ pageNumber: 1, pageSize: 20, totalCount: 0 });

  const load = async () => {
    const { data } = await axios.get<{ results: AdminJob[]; paging: PagingInfo }>(END_POINTS.ADMIN.JOBS, {
      ...withAuth,
      params: { state: state || undefined, name: name || undefined, pageNumber: paging.pageNumber, pageSize: paging.pageSize },
    });
    setRows(data.results);
    setPaging(data.paging);
  };

  useEffect(() => { load().catch(() => undefined); }, [state, name, paging.pageNumber, paging.pageSize]);
  useLiveRefresh({ intervalMs: LIVE_LIST_INTERVAL_MS, refresh: () => load() });

  const columns: GridColDef<AdminJob>[] = [
    { field: "name", headerName: t("jobs.name"), width: 160 },
    { field: "email", headerName: t("jobs.move"), flex: 1, minWidth: 180, valueGetter: (_value, row) => row.email || row.sourceUrl || row.moveId || "—" },
    { field: "state", headerName: t("jobs.state"), width: 130, renderCell: ({ value }) => <Chip size="small" label={t(`jobs.states.${value}`)} /> },
    { field: "nextRunAt", headerName: t("jobs.next"), width: 180, valueFormatter: (value) => when(value ? String(value) : undefined) },
    { field: "lastFinishedAt", headerName: t("jobs.last"), width: 180, valueFormatter: (value) => when(value ? String(value) : undefined) },
    { field: "failCount", headerName: t("jobs.fails"), width: 90 },
    { field: "failReason", headerName: t("jobs.reason"), flex: 1, minWidth: 160 },
    { field: "lockedAt", headerName: t("jobs.locked"), width: 180, valueFormatter: (value) => when(value ? String(value) : undefined) },
  ];

  const onPagination = (model: GridPaginationModel) => setPaging((prev) => ({ ...prev, pageNumber: model.page + 1, pageSize: model.pageSize }));

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1}>
        <TextField size="small" select label={t("jobs.state")} value={state} onChange={(event) => { setState(event.target.value); setPaging((prev) => ({ ...prev, pageNumber: 1 })); }} sx={{ minWidth: 160 }}>
          <MenuItem value="">{t("moves.any")}</MenuItem>
          {STATES.map((item) => <MenuItem key={item} value={item}>{t(`jobs.states.${item}`)}</MenuItem>)}
        </TextField>
        <TextField size="small" select label={t("jobs.name")} value={name} onChange={(event) => { setName(event.target.value); setPaging((prev) => ({ ...prev, pageNumber: 1 })); }} sx={{ minWidth: 180 }}>
          <MenuItem value="">{t("moves.any")}</MenuItem>
          {["move:reader", "move:designer", "move:mover", "move:checker"].map((item) => <MenuItem key={item} value={item}>{item}</MenuItem>)}
        </TextField>
      </Stack>
      <DataGrid
        rows={rows}
        columns={columns}
        getRowId={(row) => row._id}
        paginationMode="server"
        rowCount={paging.totalCount ?? 0}
        paginationModel={{ page: (paging.pageNumber ?? 1) - 1, pageSize: paging.pageSize ?? 20 }}
        onPaginationModelChange={onPagination}
        pageSizeOptions={[10, 20, 50, 100]}
        onRowClick={(params) => { if (params.row.moveId) navigate(routes.dashboard.move(params.row.moveId), { name: params.row.sourceUrl }); }}
        sx={dataGridStyle(theme)}
        autoHeight
        disableRowSelectionOnClick
      />
    </Stack>
  );
};

export default DashboardJobsPage;
