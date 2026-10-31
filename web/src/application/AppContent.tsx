import "./App.scss";

import { BrowserRouter, Route, Routes } from "react-router-dom";
import { lazy, useEffect } from "react";

import { CssBaseline } from "@mui/material";
import Ga4PageView from "src/components/analytics/Ga4PageView";
import Ga4ScrollDepth from "src/components/analytics/Ga4ScrollDepth";
import CookiePolicy from "src/components/shared/CookiePolicy/CookiePolicy";
import LoaderSpinner from "src/components/shared/Loader/LoaderSpinner";
import { LoaderVariantEnum } from "src/shared/types/types";
import NotFoundPage from "../Pages/NotFound/NotFound";
import ProtectedRoute from "./ProtectedRoute";
import { ThemeProvider } from "@mui/material/styles";
import { getThemedTheme } from "./shared/themes";
import { hasAdminRights } from "src/shared/utils/getUserRoles";
import {
  LocaleProvider,
  LocaleRedirect,
  LocaleLayout,
  useAppDirection,
} from "@yasserzakywafaa/client-core/web/i18n";
import i18n from "src/i18n/init";
import { ALL_PUBLIC_SEGMENTS, routes } from "./routes";
import { useApplicationContext } from "./store/Provider";
import { useAppResolvedThemeMode } from "./hooks/useAppResolvedThemeMode";
import { applyThemeToDOM } from "./store/store";

const FeaturesPage = lazy(() => import("../Pages/Features/FeaturesPage"));
const PricingPage = lazy(() => import("../Pages/Pricing/Pricing"));

const LoginPage = lazy(() => import("../Pages/Login"));
const RegisterPage = lazy(() => import("../Pages/Register"));

const MyProfilePage = lazy(
  () => import("../Pages/Dashboard/DashboardProfile/DashboardProfile"),
);

const ContactPage = lazy(() => import("../Pages/Contact/Contact"));

const PaymentStatusPage = lazy(
  () => import("../Pages/PaymentStatus/PaymentStatus"),
);
const PrivacyPolicyPage = lazy(
  () => import("../Pages/PrivacyPolicy/PrivacyPolicy"),
);
const TermsAndConditionsPage = lazy(
  () => import("../Pages/TermsAndConditions/TermsAndConditions"),
);

// Dashboard Layout and Pages
const DashboardLayout = lazy(
  () => import("./layouts/DashboardLayout/DashboardLayout"),
);
const DashboardPage = lazy(
  () => import("../Pages/Dashboard/DashboardOverview/DashboardOverview"),
);
const DashboardProjectsPage = lazy(
  () => import("../Pages/Dashboard/DashboardProjects/DashboardProjects"),
);
const DashboardProjectPage = lazy(
  () => import("../Pages/Dashboard/DashboardProject/DashboardProject"),
);

const DashboardCreateProjectPage = lazy(
  () =>
    import("../Pages/Dashboard/DashboardCreateProject/DashboardCreateProject"),
);

// Dashboard Layout and Pages
const DashboardAdminUsersPage = lazy(
  () =>
    import("../Pages/Dashboard/Admin/DashboardAdminUsers/DashboardAdminUsers"),
);
const DashboardAdminUserPage = lazy(
  () =>
    import("../Pages/Dashboard/Admin/DashboardAdminUser/DashboardAdminUser"),
);

const AppContent = () => {
  const {
    store: { state },
    manager: { handleInitialAuthentication },
  } = useApplicationContext();
  const direction = useAppDirection();
  const resolvedThemeMode = useAppResolvedThemeMode();
  const theme = getThemedTheme(resolvedThemeMode, direction);

  useEffect(() => {
    handleInitialAuthentication();
  }, []);

  useEffect(() => {
    applyThemeToDOM(resolvedThemeMode);
  }, [resolvedThemeMode]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />

      {state.isFetchingUserInfo && (
        <LoaderSpinner variant={LoaderVariantEnum.Dots} />
      )}

      {!state.isFetchingUserInfo && (
        <BrowserRouter>
          <LocaleProvider publicSegments={ALL_PUBLIC_SEGMENTS} i18n={i18n}>
            <Ga4PageView />
            <Ga4ScrollDepth />
            <Routes>
              <Route path={routes.root} element={<LocaleRedirect />} />

              <Route path="/:locale" element={<LocaleLayout i18n={i18n} />}>
                <Route index element={<FeaturesPage />} />
                <Route path={routes.pricing} element={<PricingPage />} />
                <Route path={routes.contact} element={<ContactPage />} />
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

              {/* Auth Routes */}
              <Route path={routes.auth.login} element={<LoginPage />} />
              <Route path={routes.auth.register} element={<RegisterPage />} />

            <Route
              path={routes.dashboard.base}
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />

              <Route
                path={routes.dashboard.projects.base}
                element={<DashboardProjectsPage />}
              />

              <Route
                path={routes.dashboard.projects.projectById(":projectId")}
                element={<DashboardProjectPage />}
              />

              <Route
                path={routes.dashboard.projects.create}
                element={<DashboardCreateProjectPage />}
              />

              <Route
                path={routes.dashboard.user.profile}
                element={<MyProfilePage />}
              />

              <Route
                path={routes.dashboard.billing.paymentStatus(":sessionId")}
                element={<PaymentStatusPage />}
              />

              {state.auth.isAuthenticated &&
                !!state.auth.user &&
                hasAdminRights(state.auth.user) && (
                  <>
                    <Route
                      path={routes.dashboard.admin.users.base}
                      element={<DashboardAdminUsersPage />}
                    />

                    <Route
                      path={routes.dashboard.user.userById(":userId")}
                      element={<DashboardAdminUserPage />}
                    />
                  </>
                )}
            </Route>

              {/* Fallback route for 404 errors */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            <CookiePolicy />
          </LocaleProvider>
        </BrowserRouter>
      )}
    </ThemeProvider>
  );
};

export default AppContent;
