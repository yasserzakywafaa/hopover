import { ReactNode, useEffect, useState } from "react";

import { routes } from "./routes";
import { useApplicationContext } from "./store/Provider";
import { useNavigate } from "react-router-dom";

const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const navigate = useNavigate();
  const {
    store: { state },
    manager: { handleInitialAuthentication },
  } = useApplicationContext();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    handleInitialAuthentication().finally(() => {
      if (active) setChecked(true);
    });
    return () => {
      active = false;
    };
  }, [handleInitialAuthentication]);

  useEffect(() => {
    if (checked && !state.auth.user) navigate(routes.auth.login, { replace: true });
  }, [checked, state.auth.user, navigate]);

  if (!checked || !state.auth.user) return null;
  return <>{children}</>;
};

export default ProtectedRoute;
