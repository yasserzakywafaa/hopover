import { Breadcrumbs, Link as MuiLink, Typography } from "@mui/material";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { routes } from "src/application/routes";
import { useDashboardSelection } from "../../DashboardSelection";

const LABELS: Record<string, string> = {
  dashboard: "dashboard",
  moves: "moves",
  customers: "customers",
  "preview-stores": "stores",
  jobs: "jobs",
  team: "team",
};

const DashboardBreadcrumbs = () => {
  const { t } = useTranslation("dashboard");
  const { pathname } = useLocation();
  const { label } = useDashboardSelection();
  const parts = pathname.split("/").filter(Boolean);

  return (
    <Breadcrumbs>
      {parts.map((part, index) => {
        const path = `/${parts.slice(0, index + 1).join("/")}`;
        const isLast = index === parts.length - 1;
        const text = isLast && label ? label : t(`breadcrumbs.${LABELS[part] ?? "record"}`, { defaultValue: decodeURIComponent(part) });
        if (isLast || path === routes.dashboard.base) return <Typography key={path}>{text}</Typography>;
        return <MuiLink key={path} component={Link} to={path} underline="hover" color="inherit">{text}</MuiLink>;
      })}
    </Breadcrumbs>
  );
};

export default DashboardBreadcrumbs;
