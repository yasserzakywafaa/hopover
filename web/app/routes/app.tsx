import { useLocation } from "react-router";
import { useHydrated } from "@yasserzakywafaa/client-core/web/framework";

import App from "src/application/App";
import LoaderSpinner from "src/components/shared/Loader/LoaderSpinner";
import { LoaderVariantEnum } from "src/shared/types/types";
import { isPrerenderedPath } from "src/application/routes";

/**
 * Every page: the app's own routes decide what renders. The app shell (move
 * links, login, dashboard) depends on the visitor's language, session and
 * data fetched in the browser, so the server and the first client render show
 * the loader, as the SPA did, and the app renders once hydrated.
 */
export default function AppRoute() {
  const { pathname } = useLocation();
  const hydrated = useHydrated();
  if (!hydrated && !isPrerenderedPath(pathname)) {
    return <LoaderSpinner variant={LoaderVariantEnum.Dots} />;
  }
  return <App />;
}
