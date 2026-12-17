import "./App.scss";

import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { lazy, useEffect } from "react";
import {
  LocaleLayout,
  LocaleProvider,
  LocaleRedirect,
  useAppDirection,
} from "@yasserzakywafaa/client-core/web/i18n";

import { Analytics } from "@yasserzakywafaa/client-core/web/analytics";
import CookiePolicy from "src/components/shared/CookiePolicy/CookiePolicy";
import { CssBaseline } from "@mui/material";
import Ga4PageView from "src/components/analytics/Ga4PageView";
import Ga4ScrollDepth from "src/components/analytics/Ga4ScrollDepth";
import NotFoundPage from "../Pages/NotFound/NotFound";
import { ThemeProvider } from "@mui/material/styles";
import { getGa4Options } from "src/shared/utils/ga4";
import { applyThemeToDOM } from "./store/store";
import { getThemedTheme } from "./shared/themes";
import i18n from "src/i18n/init";
import { localeConfig } from "src/i18n/localeConfig";
import { ALL_PUBLIC_SEGMENTS, routes } from "./routes";
import ProtectedRoute from "./ProtectedRoute";
import { hasAdminRights } from "src/shared/utils/getUserRoles";
import { useAppResolvedThemeMode } from "./hooks/useAppResolvedThemeMode";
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
  const resolvedThemeMode = useAppResolvedThemeMode();
  const theme = getThemedTheme(resolvedThemeMode, direction);

  useEffect(() => {
    handleInitialTracking();
  }, []);

  useEffect(() => {
    applyThemeToDOM(resolvedThemeMode);
  }, [resolvedThemeMode]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Analytics {...getGa4Options()} />

      <BrowserRouter>
        <LocaleProvider
          publicSegments={ALL_PUBLIC_SEGMENTS}
          i18n={i18n}
          localeConfig={localeConfig}
        >
          <Ga4PageView />
          <Ga4ScrollDepth />
          <Routes>
            <Route
              path={routes.root}
              element={<LocaleRedirect localeConfig={localeConfig} />}
            />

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
          <CookiePolicy />
        </LocaleProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
};

export default AppContent;
