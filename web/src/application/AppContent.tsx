import "./App.scss";

import { BrowserRouter, Route, Routes } from "react-router-dom";
import { lazy, useEffect } from "react";
import {
  LocaleLayout,
  LocaleProvider,
  LocaleRedirect,
  useAppDirection,
} from "@yasserzakywafaa/client-core/web/i18n";

import CookiePolicy from "src/components/shared/CookiePolicy/CookiePolicy";
import { CssBaseline } from "@mui/material";
import Ga4PageView from "src/components/analytics/Ga4PageView";
import Ga4ScrollDepth from "src/components/analytics/Ga4ScrollDepth";
import NotFoundPage from "../Pages/NotFound/NotFound";
import { ThemeProvider } from "@mui/material/styles";
import { applyThemeToDOM } from "./store/store";
import { getThemedTheme } from "./shared/themes";
import i18n from "src/i18n/init";
import { localeConfig } from "src/i18n/localeConfig";
import { ALL_PUBLIC_SEGMENTS, routes } from "./routes";
import { useAppResolvedThemeMode } from "./hooks/useAppResolvedThemeMode";
import { useApplicationContext } from "./store/Provider";
import { NICHE_BASE } from "../Pages/Niche/niches";

const FeaturesPage = lazy(() => import("../Pages/Features/FeaturesPage"));
const PricingPage = lazy(() => import("../Pages/Pricing/Pricing"));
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

const AppContent = () => {
  const {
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

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          <CookiePolicy />
        </LocaleProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
};

export default AppContent;
