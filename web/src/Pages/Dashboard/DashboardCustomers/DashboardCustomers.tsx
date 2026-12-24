import { DataGrid, GridColDef, GridPaginationModel } from "@mui/x-data-grid";
import { Stack, TextField } from "@mui/material";
import { useEffect, useState } from "react";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";
import { createMorphRow, useMorphNavigate } from "@yasserzakywafaa/client-core/web/motion/grid";

import { CustomerSummary } from "src/shared/types/admin";
import { LIVE_LIST_INTERVAL_MS } from "src/shared/live/intervals";
import { PagingInfo } from "src/shared/types/types";
import END_POINTS from "src/application/shared/endpoints";
import axios, { withAuth } from "src/application/shared/axiosConfig";
import { dataGridStyle } from "src/application/shared/themes";
import { money, when } from "../shared/format";
import NameLink from "../shared/NameLink";
import { routes } from "src/application/routes";
import { useLiveRefresh } from "src/shared/live/useLiveRefresh";

/** The grid's row: it grows into the customer's page. */
const CustomerRow = createMorphRow(routes.dashboard.customer);

const DashboardCustomersPage = () => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const navigate = useMorphNavigate();
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<CustomerSummary[]>([]);
  const [paging, setPaging] = useState<PagingInfo>({ pageNumber: 1, pageSize: 20, totalCount: 0 });

  const load = async () => {
    const { data } = await axios.get<{ results: CustomerSummary[]; paging: PagingInfo }>(END_POINTS.ADMIN.CUSTOMERS, {
      ...withAuth,
      params: { search: search || undefined, pageNumber: paging.pageNumber, pageSize: paging.pageSize },
    });
    setRows(data.results);
    setPaging(data.paging);
  };

  useEffect(() => { load().catch(() => undefined); }, [search, paging.pageNumber, paging.pageSize]);
  useLiveRefresh({ intervalMs: LIVE_LIST_INTERVAL_MS, refresh: () => load() });

  const columns: GridColDef<CustomerSummary>[] = [
    { field: "email", headerName: t("customers.email"), flex: 1, minWidth: 220, renderCell: ({ row, tabIndex }) => <NameLink to={routes.dashboard.customer(row.email)} name={row.email} tabIndex={tabIndex} /> },
    { field: "movesCount", headerName: t("customers.moves"), width: 100 },
    { field: "previews", headerName: t("customers.previews"), width: 110 },
    { field: "fullMoves", headerName: t("customers.full"), width: 110 },
    { field: "paidCount", headerName: t("customers.paid"), width: 90 },
    { field: "revenueCents", headerName: t("customers.revenue"), width: 130, valueFormatter: (value) => money(Number(value ?? 0)) },
    { field: "lastStatus", headerName: t("customers.lastStatus"), width: 150, valueFormatter: (value) => t(`status.${String(value)}`, { defaultValue: String(value ?? "") }) },
    { field: "lastMoveAt", headerName: t("customers.lastMove"), width: 180, valueFormatter: (value) => when(String(value ?? "")) },
  ];

  const onPagination = (model: GridPaginationModel) => setPaging((prev) => ({ ...prev, pageNumber: model.page + 1, pageSize: model.pageSize }));

  return (
    <Stack spacing={2}>
      <TextField size="small" label={t("moves.search")} value={search} onChange={(event) => { setSearch(event.target.value); setPaging((prev) => ({ ...prev, pageNumber: 1 })); }} sx={{ maxWidth: 320 }} />
      <DataGrid
        rows={rows}
        columns={columns}
        getRowId={(row) => row.email}
        paginationMode="server"
        rowCount={paging.totalCount ?? 0}
        paginationModel={{ page: (paging.pageNumber ?? 1) - 1, pageSize: paging.pageSize ?? 20 }}
        onPaginationModelChange={onPagination}
        pageSizeOptions={[10, 20, 50, 100]}
        onRowClick={(params) => navigate(routes.dashboard.customer(params.row.email), { name: params.row.email })}
        slots={{ row: CustomerRow }}
        sx={dataGridStyle(theme)}
        autoHeight
        disableRowSelectionOnClick
      />
    </Stack>
  );
};

export default DashboardCustomersPage;
