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
}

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

  usePageSeo({
    title: fullTitle,
    noIndex,
    seo,
    getAppUrl: () => APP_CONSTANTS.APP_URL,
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
        {children}
      </Box>

      <Footer />
      <ScrollToTopButton />

      {isPageLoading && <LoaderSpinner position="fixed" />}
    </>
  );
};

export default Page;
