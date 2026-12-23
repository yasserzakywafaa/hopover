import { NotFound } from "@yasserzakywafaa/client-core/web/errors";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { routes } from "src/application/routes";
import Page from "src/components/shared/Page/Page";
import MissedHop from "./MissedHop";

/** client-core's 404 page: Hopover's mark, with nothing where the hop should land. */
const NotFoundPage = () => {
  const { t } = useTranslation("page");
  const localizedPath = useLocalizedPath();

  return (
    <Page title={t("notFound.pageTitle")} noIndex>
      <NotFound
        text={{
          title: t("notFound.title"),
          body: t("notFound.body"),
          home: t("notFound.goToMain"),
        }}
        layout="split"
        buttonLook="theme"
        illustration={<MissedHop />}
        slotProps={{
          kicker: { variant: "label", sx: { fontWeight: 400, color: "var(--label)" } },
          title: { variant: "h1" },
          homeButton: {
            component: Link,
            to: localizedPath(routes.features),
            size: "large",
          },
        }}
      />
    </Page>
  );
};

export default NotFoundPage;
