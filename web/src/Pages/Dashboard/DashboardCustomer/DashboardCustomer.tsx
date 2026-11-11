import { DataGrid, GridColDef } from "@mui/x-data-grid";
import { Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";

import { AdminMove, CustomerSummary } from "src/shared/types/admin";
import END_POINTS from "src/application/shared/endpoints";
import PanelCard from "src/components/shared/PanelCard/PanelCard";
import axios, { withAuth } from "src/application/shared/axiosConfig";
import { dataGridStyle } from "src/application/shared/themes";
import { money, when } from "../shared/format";
import { routes } from "src/application/routes";
import { useDashboardSelection } from "src/application/layouts/DashboardLayout/DashboardSelection";

const DashboardCustomerPage = () => {
  const { email = "" } = useParams();
  const decoded = decodeURIComponent(email);
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const navigate = useNavigate();
  const { setLabel } = useDashboardSelection();
  const [customer, setCustomer] = useState<CustomerSummary | null>(null);
  const [moves, setMoves] = useState<AdminMove[]>([]);

  useEffect(() => {
    setLabel(decoded);
    axios.get<{ customer: CustomerSummary; moves: AdminMove[] }>(END_POINTS.ADMIN.CUSTOMER(decoded), withAuth)
      .then(({ data }) => { setCustomer(data.customer); setMoves(data.moves); })
      .catch(() => setCustomer(null));
    return () => setLabel(undefined);
  }, [decoded, setLabel]);

  const columns: GridColDef<AdminMove>[] = [
    { field: "createdAt", headerName: t("moves.created"), width: 180, valueFormatter: (value) => when(String(value ?? "")) },
    { field: "sourceUrl", headerName: t("moves.source"), flex: 1 },
    { field: "status", headerName: t("moves.status"), width: 150, valueFormatter: (value) => t(`status.${String(value)}`, { defaultValue: String(value ?? "") }) },
    { field: "tier", headerName: t("moves.tier"), width: 120 },
  ];

  if (!customer) return <Typography>{t("customers.notFound")}</Typography>;

  return (
    <>
      <PanelCard title={customer.email} helper={`${customer.movesCount} · ${money(customer.revenueCents)}`}>
        <span>{t(`status.${customer.lastStatus}`)} · {when(customer.lastMoveAt)}</span>
      </PanelCard>
      <DataGrid
        rows={moves}
        columns={columns}
        getRowId={(row) => row._id}
        autoHeight
        hideFooter
        disableRowSelectionOnClick
        onRowClick={(params) => navigate(routes.dashboard.move(String(params.id)))}
        sx={{ ...dataGridStyle(theme), mt: 2 }}
      />
    </>
  );
};

export default DashboardCustomerPage;
