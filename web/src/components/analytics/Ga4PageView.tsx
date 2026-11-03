import { describePath, redactLocation, redactPath, trackGa4PageView } from "src/shared/utils/ga4";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Sends every page view, the first one included: the gtag config is loaded
 * with send_page_view: false so the move token in /m/:token never reaches GA.
 * Each view carries page_type and niche, so GA4 can group the landing pages.
 */
const Ga4PageView = () => {
  const location = useLocation();

  useEffect(() => {
    // Let the page set its <title> first.
    const timer = setTimeout(() => {
      const where = describePath(location.pathname);
      trackGa4PageView({
        page_path: redactPath(location.pathname + location.search),
        page_title: document.title,
        page_location: redactLocation(window.location.href),
        page_type: where.page_type,
        niche: where.niche,
        content_group: where.niche ? `niche:${where.niche}` : where.page_type,
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [location.pathname, location.search]);

  return null;
};

export default Ga4PageView;
