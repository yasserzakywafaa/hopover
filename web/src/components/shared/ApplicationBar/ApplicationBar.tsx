import { AppBar, Container, Toolbar } from "@mui/material";
import { useMatch, useNavigate } from "react-router-dom";

import ApplicationBarDesktopView from "./features/ApplicationBarDesktopView";
import ApplicationBarMobileView from "./features/ApplicationBarMobileView";
import { routes } from "src/application/routes";
import { scrollToSection } from "@yasserzakywafaa/client-core/web";
import { trackEvent } from "src/shared/utils/ga4";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { useState } from "react";

export interface PagesMatch {
  isFeaturesPage: boolean;
  isPricingPage: boolean;
  isContactPage: boolean;
  isBlogPage: boolean;
}

/** Nav items, in order. `section` ids scroll on the landing page. */
export const NAV_ITEMS = [
  { id: "how-it-works", labelKey: "nav.howItWorks", section: true },
  { id: "what-moves", labelKey: "nav.whatMoves", section: true },
  { id: "compare", labelKey: "nav.compare", section: true },
  { id: "pricing", labelKey: "nav.pricing", section: false },
  { id: "blog", labelKey: "nav.blog", section: false },
  { id: "contact", labelKey: "nav.contact", section: false },
] as const;

export const PREVIEW_SECTION_ID = "start";

const ApplicationBar = () => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const navigate = useNavigate();
  const localizedPath = useLocalizedPath();

  const pagesMatch: PagesMatch = {
    isFeaturesPage: !!useMatch({ path: "/:locale", end: true }),
    isPricingPage: !!useMatch("/:locale/pricing"),
    isContactPage: !!useMatch("/:locale/contact"),
    isBlogPage: !!useMatch("/:locale/blog/*"),
  };

  const handleSetDrawer = (isOpen: boolean) => () => setIsDrawerOpen(isOpen);

  const handleOnMenuItemClick = (id: string) => () => {
    trackEvent("nav_click", { link_name: id });
    setIsDrawerOpen(false);

    switch (id) {
      case "home":
        navigate(localizedPath(routes.features));
        return;
      case "pricing":
        navigate(localizedPath(routes.pricing));
        return;
      case "contact":
        navigate(localizedPath(routes.contact));
        return;
      case "blog":
        navigate(localizedPath(routes.blog));
        return;
      default:
        // Landing-page sections: scroll if we are there, otherwise go there first.
        if (pagesMatch.isFeaturesPage || document.getElementById(id)) scrollToSection(id);
        else navigate(`${localizedPath(routes.features)}#${id}`);
    }
  };

  return (
    <AppBar
      position="sticky"
      sx={{
        top: 0,
        // The page background of the active scheme (--surface), 72% opaque.
        backgroundColor: "color-mix(in srgb, var(--surface) 72%, transparent)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        borderBottom: "1px solid",
        borderColor: "divider",
        color: "text.primary",
        zIndex: (theme) => theme.zIndex.appBar,
      }}
    >
      <Container maxWidth="lg">
        <Toolbar
          disableGutters
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            minHeight: { xs: 56, md: 64 },
          }}
        >
          <ApplicationBarDesktopView
            pagesMatch={pagesMatch}
            handleOnMenuItemClick={handleOnMenuItemClick}
          />
          <ApplicationBarMobileView
            pagesMatch={pagesMatch}
            isDrawerOpen={isDrawerOpen}
            handleSetDrawer={handleSetDrawer}
            handleOnMenuItemClick={handleOnMenuItemClick}
          />
        </Toolbar>
      </Container>
    </AppBar>
  );
};

export default ApplicationBar;
