import { Box, Container, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";

import { useDashboardProjectContext } from "./store/Provider";
import { useEffect } from "react";
import { useParams } from "react-router-dom";

const DashboardProject = () => {
  const { t } = useTranslation("dashboard");
  const { projectId } = useParams<{ projectId: string }>();
  const {
    store: {
      state: { project },
    },
    manager: { setUp },
  } = useDashboardProjectContext();

  useEffect(() => {
    if (projectId) {
      setUp(projectId);
    }
  }, [projectId]);

  return (
    <Container maxWidth="xl" sx={{ margin: 0 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", mb: 2 }}>
        <Typography variant="h4" component="h1" color="primary" gutterBottom>
          {project?.name || t("project.fallbackTitle")}
        </Typography>
      </Box>
    </Container>
  );
};

export default DashboardProject;
