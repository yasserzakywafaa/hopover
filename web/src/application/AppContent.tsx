import "./App.scss";

import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { lazy, useEffect, useMemo } from "react";
import {
  LocaleLayout,
  LocaleProvider,
  useAppDirection,
} from "@yasserzakywafaa/client-core/web/i18n";

import { Analytics } from "@yasserzakywafaa/client-core/web/analytics";
import CookiePolicy from "src/components/shared/CookiePolicy/CookiePolicy";
import { CssBaseline } from "@mui/material";
import Ga4PageView from "src/components/analytics/Ga4PageView";
import Ga4ScrollDepth from "src/components/analytics/Ga4ScrollDepth";
import NotFoundPage from "../Pages/NotFound/NotFound";
import { Notification } from "src/components/shared/Notification/Notification";
import { ThemeProvider } from "@mui/material/styles";
import { getGa4Options } from "src/shared/utils/ga4";
import { createAppTheme } from "./shared/themes";
import i18n from "src/i18n/init";
import { localeConfig } from "src/i18n/localeConfig";
import { ALL_PUBLIC_SEGMENTS, routes } from "./routes";
import ProtectedRoute from "./ProtectedRoute";
import { hasAdminRights } from "src/shared/utils/getUserRoles";
import { ColorSchemeSync } from "./ColorSchemeSync";
import APP_CONSTANTS from "./shared/app_constants";
import { DEFAULT_THEME_PREFERENCE } from "./store/state";
import { ErrorBoundary } from "src/components/shared/ErrorBoundary";
import { useApplicationContext } from "./store/Provider";
import { NICHE_BASE } from "../Pages/Niche/niches";

const FeaturesPage = lazy(() => import("../Pages/Features/FeaturesPage"));
const PricingPage = lazy(() => import("../Pages/Pricing/Pricing"));
const FreeMigrationPage = lazy(() => import("../Pages/FreeMigration/FreeMigration"));
const ContactPage = lazy(() => import("../Pages/Contact/Contact"));
const PrivacyPolicyPage = lazy(
  () => import("../Pages/PrivacyPolicy/PrivacyPolicy"),
);
const NichePage = lazy(() => import("../Pages/Niche/NichePage"));
const BlogIndexPage = lazy(() => import("../Pages/Blog").then((blog) => ({ default: blog.BlogIndexPage })));
const BlogPostPage = lazy(() => import("../Pages/Blog").then((blog) => ({ default: blog.BlogPostPage })));
const MoveStatusPage = lazy(() => import("../Pages/MoveStatus/MoveStatus"));
const TermsAndConditionsPage = lazy(
  () => import("../Pages/TermsAndConditions/TermsAndConditions"),
);
const LoginPage = lazy(() => import("../Pages/Auth/Login"));
const UnauthorizedPage = lazy(() => import("../Pages/Auth/Unauthorized"));
const DashboardLayout = lazy(() => import("./layouts/DashboardLayout/DashboardLayout"));
const DashboardMovesPage = lazy(() => import("../Pages/Dashboard/DashboardMoves/DashboardMoves"));
const DashboardMovePage = lazy(() => import("../Pages/Dashboard/DashboardMove/DashboardMove"));
const DashboardCustomersPage = lazy(() => import("../Pages/Dashboard/DashboardCustomers/DashboardCustomers"));
const DashboardCustomerPage = lazy(() => import("../Pages/Dashboard/DashboardCustomer/DashboardCustomer"));
const DashboardPreviewStoresPage = lazy(() => import("../Pages/Dashboard/DashboardPreviewStores/DashboardPreviewStores"));
const DashboardJobsPage = lazy(() => import("../Pages/Dashboard/DashboardJobs/DashboardJobs"));
const DashboardTeamPage = lazy(() => import("../Pages/Dashboard/DashboardTeam/DashboardTeam"));

const AppContent = () => {
  const {
    store: { state },
    manager: { handleInitialTracking },
  } = useApplicationContext();
  const direction = useAppDirection();
  const theme = useMemo(() => createAppTheme(direction), [direction]);
  const { pathname } = useLocation();

  useEffect(() => {
    handleInitialTracking();
  }, []);

  return (
    <ThemeProvider
      theme={theme}
      defaultMode={DEFAULT_THEME_PREFERENCE}
      modeStorageKey={APP_CONSTANTS.DESIGN.LOCAL_STORAGE_APP_THEME}
    >
      <ColorSchemeSync preference={state.themePreference} />
      <CssBaseline />
      <Analytics {...getGa4Options()} />
      <Notification />

      <LocaleProvider
        publicSegments={ALL_PUBLIC_SEGMENTS}
        i18n={i18n}
        localeConfig={localeConfig}
      >
        <Ga4PageView />
        <Ga4ScrollDepth />
        {/* A page that fails as a whole (not just its content) still
            leaves the app running: the next link resets it. */}
        <ErrorBoundary resetKey={pathname}>
          <Routes>
            <Route
              path="/:locale"
              element={<LocaleLayout i18n={i18n} localeConfig={localeConfig} />}
            >
              <Route index element={<FeaturesPage />} />
              <Route path={routes.pricing} element={<PricingPage />} />
              <Route path={routes.freeMigration} element={<FreeMigrationPage />} />
              <Route path={routes.contact} element={<ContactPage />} />
              <Route path={routes.blog} element={<BlogIndexPage />} />
              <Route path={`${routes.blog}/:slug`} element={<BlogPostPage />} />
              <Route path={`${NICHE_BASE}/:niche`} element={<NichePage />} />
              <Route
                path={routes.privacyPolicy}
                element={<PrivacyPolicyPage />}
              />
              <Route
                path={routes.termsAndConditions}
                element={<TermsAndConditionsPage />}
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            {/* Private move link: not locale-prefixed, noindex */}
            <Route path={routes.move.status(":token")} element={<MoveStatusPage />} />

            <Route path={routes.auth.login} element={<LoginPage />} />
            <Route path={routes.auth.unauthorized} element={<UnauthorizedPage />} />
            <Route
              path={routes.dashboard.base}
              element={
                <ProtectedRoute>
                  {hasAdminRights(state.auth.user) ? <DashboardLayout /> : <UnauthorizedPage />}
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to={routes.dashboard.moves} replace />} />
              <Route path="moves" element={<DashboardMovesPage />} />
              <Route path="moves/:moveId" element={<DashboardMovePage />} />
              <Route path="customers" element={<DashboardCustomersPage />} />
              <Route path="customers/:email" element={<DashboardCustomerPage />} />
              <Route path="preview-stores" element={<DashboardPreviewStoresPage />} />
              <Route path="jobs" element={<DashboardJobsPage />} />
              <Route path="team" element={<DashboardTeamPage />} />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </ErrorBoundary>
        <CookiePolicy />
      </LocaleProvider>
    </ThemeProvider>
  );
};

export default AppContent;
