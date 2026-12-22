import "./Page.scss";

import { CSSProperties, useEffect } from "react";
import { PageSeoConfig, usePageSeo } from "@yasserzakywafaa/client-core/web/seo";

import APP_CONSTANTS from "src/application/shared/app_constants";
import ApplicationBar from "../ApplicationBar/ApplicationBar";
import { Box } from "@mui/material";
import Footer from "../Footer/Footer";
import LaunchBanner from "../LaunchBanner/LaunchBanner";
import LoaderSpinner from "../Loader/LoaderSpinner";
import { Notification } from "../Notification/Notification";
import ScrollToTopButton from "../ScrollToTopButton";
import classNames from "classnames";
import { scrollToTop } from "@yasserzakywafaa/client-core/web";
import { useApplicationContext } from "src/application/store/Provider";
import { useLocation } from "react-router-dom";
import { ErrorBoundary } from "src/components/shared/ErrorBoundary";
import { usePrerenderHead } from "./usePrerenderHead";

export interface PageProps {
  title: string;
  id?: string;
  className?: string;
  isLoading?: boolean;
  noIndex?: boolean;
  /** Provide for indexable public pages to emit canonical + hreflang + OG. */
  seo?: PageSeoConfig;
  style?: CSSProperties;
  children?: React.ReactNode;
  /** Extra head tags for the server-rendered HTML (after the page's own). */
  prerenderHead?: Array<[string, string]>;
}

/** Stable reference: usePageSeo lists it as an effect dependency. */
const getAppUrl = () => APP_CONSTANTS.APP_URL;

/**
 * Page shell: sticky header, then the Swissli hairline frame (a centre column
 * bounded by 1px rules), then the footer.
 */
const Page = (params: PageProps) => {
  const { id, title, style, children, isLoading, noIndex = false, seo, className = "" } =
    params;
  const {
    store: {
      state: { isFetching },
      setPreviousUrl,
    },
  } = useApplicationContext();
  const location = useLocation();

  const isPageLoading = isLoading || isFetching;

  useEffect(() => {
    if (!location.hash) scrollToTop();
    return () => setPreviousUrl(location.pathname);
  }, []);

  useEffect(() => {
    if (!location.hash) return;
    const timer = setTimeout(() => {
      document
        .getElementById(location.hash.replace("#", ""))
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 400);
    return () => clearTimeout(timer);
  }, [location.hash]);

  // Every tab and search result says whose page it is.
  const fullTitle = /hopover/i.test(title) ? title : `${title} | Hopover`;

  usePrerenderHead({ ...params, title: fullTitle });

  usePageSeo({
    title: fullTitle,
    noIndex,
    seo,
    getAppUrl,
  });

  return (
    <>
      <Notification />
      <LaunchBanner />
      <ApplicationBar />

      <Box
        component="main"
        id={id}
        style={style}
        className={classNames("page", className)}
        sx={{
          maxWidth: "calc(var(--col) + 2px)",
          mx: "auto",
          borderLeft: { md: "1px solid var(--line)" },
          borderRight: { md: "1px solid var(--line)" },
          minHeight: "calc(100svh - var(--header-h))",
        }}
      >
        {/* A failing section keeps the header and footer usable. */}
        <ErrorBoundary resetKey={location.pathname}>
          {children}
        </ErrorBoundary>
      </Box>

      <Footer />
      <ScrollToTopButton />

      {isPageLoading && <LoaderSpinner position="fixed" />}
    </>
  );
};

export default Page;
