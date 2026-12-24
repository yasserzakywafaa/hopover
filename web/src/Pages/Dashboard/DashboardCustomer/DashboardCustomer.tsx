import { DataGrid, GridColDef } from "@mui/x-data-grid";
import { Box, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";
import { useMorph } from "@yasserzakywafaa/client-core/web/motion";
import { createMorphRow, useMorphNavigate } from "@yasserzakywafaa/client-core/web/motion/grid";

import { AdminMove, CustomerSummary } from "src/shared/types/admin";
import END_POINTS from "src/application/shared/endpoints";
import PanelCard from "src/components/shared/PanelCard/PanelCard";
import axios, { withAuth } from "src/application/shared/axiosConfig";
import { dataGridStyle } from "src/application/shared/themes";
import { money, when } from "../shared/format";
import NameLink from "../shared/NameLink";
import { routes } from "src/application/routes";
import { useDashboardSelection } from "src/application/layouts/DashboardLayout/DashboardSelection";

/** The grid's row: it grows into the move's page. */
const MoveRow = createMorphRow(routes.dashboard.move);

const CustomerContent = ({ email }: { email: string }) => {
  const morph = useMorph(routes.dashboard.customer(email));
  const { t } = useTranslation("dashboard");
  const theme = useTheme();
  const navigate = useMorphNavigate();
  const { setLabel } = useDashboardSelection();
  const [customer, setCustomer] = useState<CustomerSummary | null>(null);
  const [moves, setMoves] = useState<AdminMove[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setLabel(email);
    axios.get<{ customer: CustomerSummary; moves: AdminMove[] }>(END_POINTS.ADMIN.CUSTOMER(email), withAuth)
      .then(({ data }) => { setCustomer(data.customer); setMoves(data.moves); })
      .catch(() => setCustomer(null))
      .finally(() => setIsLoading(false));
    return () => setLabel(undefined);
  }, [email, setLabel]);

  const columns: GridColDef<AdminMove>[] = [
    { field: "createdAt", headerName: t("moves.created"), width: 180, valueFormatter: (value) => when(String(value ?? "")) },
    { field: "sourceUrl", headerName: t("moves.source"), flex: 1, minWidth: 180, renderCell: ({ row, tabIndex }) => <NameLink to={routes.dashboard.move(row._id)} name={row.sourceUrl} tabIndex={tabIndex} /> },
    { field: "status", headerName: t("moves.status"), width: 150, valueFormatter: (value) => t(`status.${String(value)}`, { defaultValue: String(value ?? "") }) },
    { field: "tier", headerName: t("moves.tier"), width: 120 },
  ];

  const title = <span style={{ display: "inline-block", ...morph("title") }}>{email}</span>;

  if (!customer)
    return (
      <Box style={morph("card")}>
        <PanelCard title={title}>
          <Typography>{t(isLoading ? "moves.loading" : "customers.notFound")}</Typography>
        </PanelCard>
      </Box>
    );

  return (
    <Box style={morph("card")}>
      <PanelCard title={title} helper={`${customer.movesCount} · ${money(customer.revenueCents)}`}>
        <span>{t(`status.${customer.lastStatus}`)} · {when(customer.lastMoveAt)}</span>
      </PanelCard>
      <DataGrid
        rows={moves}
        columns={columns}
        getRowId={(row) => row._id}
        autoHeight
        hideFooter
        disableRowSelectionOnClick
        onRowClick={(params) => navigate(routes.dashboard.move(params.row._id), { name: params.row.sourceUrl })}
        slots={{ row: MoveRow }}
        sx={{ ...dataGridStyle(theme), mt: 2 }}
      />
    </Box>
  );
};

/** Keyed: another customer starts from an empty page, never from the last one's data. */
const DashboardCustomerPage = () => {
  const email = decodeURIComponent(useParams().email ?? "");
  return <CustomerContent key={email} email={email} />;
};

export default DashboardCustomerPage;
