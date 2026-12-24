import { Button, MenuItem, Stack, TextField } from "@mui/material";
import { DataGrid, GridColDef, GridPaginationModel } from "@mui/x-data-grid";
import { useEffect, useState } from "react";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";
import { collapseGridRow } from "@yasserzakywafaa/client-core/web/motion";

import { User, UserRole, UserStatus } from "src/shared/types/user";
import { PagingInfo } from "src/shared/types/types";
import END_POINTS from "src/application/shared/endpoints";
import ProfileAvatar from "src/components/shared/ProfileAvatar";
import axios, { withAuth } from "src/application/shared/axiosConfig";
import { getAxiosError } from "src/shared/utils/getAxiosError";
import { dataGridStyle } from "src/application/shared/themes";
import { when } from "../shared/format";
import { useApplicationContext } from "src/application/store/Provider";

const DashboardTeamPage = () => {
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const { store: { state: app } } = useApplicationContext();
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<User[]>([]);
  const [paging, setPaging] = useState<PagingInfo>({ pageNumber: 1, pageSize: 20, totalCount: 0 });

  const load = async () => {
    const { data } = await axios.get<{ results: User[]; paging: PagingInfo }>(END_POINTS.ADMIN.USERS, {
      ...withAuth,
      params: { search: search || undefined, pageNumber: paging.pageNumber, pageSize: paging.pageSize },
    });
    setRows(data.results);
    setPaging(data.paging);
  };

  useEffect(() => { load().catch(() => undefined); }, [search, paging.pageNumber, paging.pageSize]);

  const change = async (request: Promise<unknown>, reload: () => Promise<void> = load) => {
    try {
      await request;
      await reload();
    } catch (error) {
      getAxiosError(error);
    }
  };

  /** Once the server has deleted the account, its row closes. */
  const handleDelete = (id: string) => {
    if (!window.confirm(t("team.confirmDelete"))) return;
    change(axios.delete(END_POINTS.ADMIN.USER_DELETE(id), withAuth), () => collapseGridRow(id, load));
  };

  const columns: GridColDef<User>[] = [
    { field: "name", headerName: t("team.person"), flex: 1, minWidth: 200, renderCell: ({ row }) => <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}><ProfileAvatar user={row} /><span>{row.name?.givenName} {row.name?.familyName}</span></Stack> },
    { field: "email", headerName: t("team.email"), flex: 1, minWidth: 180, valueGetter: (_value, row) => row.email || row.phoneNumber || "—" },
    { field: "role", headerName: t("team.role"), width: 160, renderCell: ({ row }) => (
      <TextField select size="small" value={row.role} disabled={row._id === app.auth.user?._id} onChange={(event) => change(axios.put(END_POINTS.ADMIN.USER_ROLE(row._id!), { role: event.target.value }, withAuth))}>
        <MenuItem value={UserRole.admin}>{t("team.admin")}</MenuItem>
        <MenuItem value={UserRole.user}>{t("team.member")}</MenuItem>
      </TextField>
    ) },
    { field: "status", headerName: t("team.status"), width: 120 },
    { field: "lastLogin", headerName: t("team.lastLogin"), width: 180, valueFormatter: (value) => when(String(value ?? "")) },
    { field: "actions", headerName: t("team.actions"), width: 220, sortable: false, renderCell: ({ row }) => {
      const self = row._id === app.auth.user?._id;
      return (
        <Stack direction="row" spacing={1}>
          {row.status === UserStatus.blocked ? (
            <Button size="small" disabled={self} onClick={() => change(axios.post(END_POINTS.ADMIN.USER_UNBLOCK(row._id!), {}, withAuth))}>{t("team.unblock")}</Button>
          ) : (
            <Button size="small" disabled={self} onClick={() => change(axios.post(END_POINTS.ADMIN.USER_BLOCK(row._id!), {}, withAuth))}>{t("team.block")}</Button>
          )}
          <Button size="small" color="error" disabled={self} onClick={() => handleDelete(row._id!)}>{t("team.delete")}</Button>
        </Stack>
      );
    } },
  ];

  const onPagination = (model: GridPaginationModel) => setPaging((prev) => ({ ...prev, pageNumber: model.page + 1, pageSize: model.pageSize }));

  return (
    <Stack spacing={2}>
      <TextField size="small" label={t("moves.search")} value={search} onChange={(event) => { setSearch(event.target.value); setPaging((prev) => ({ ...prev, pageNumber: 1 })); }} sx={{ maxWidth: 320 }} />
      <DataGrid rows={rows} columns={columns} getRowId={(row) => row._id ?? row.userId} paginationMode="server" rowCount={paging.totalCount ?? 0} paginationModel={{ page: (paging.pageNumber ?? 1) - 1, pageSize: paging.pageSize ?? 20 }} onPaginationModelChange={onPagination} pageSizeOptions={[10, 20, 50]} sx={dataGridStyle(theme)} autoHeight disableRowSelectionOnClick />
    </Stack>
  );
};

export default DashboardTeamPage;
