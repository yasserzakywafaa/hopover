import { createAppI18n } from "@yasserzakywafaa/client-core/web/i18n";

import enCommon from "./locales/en/common.json";
import enPage from "./locales/en/page.json";
import enAuth from "./locales/en/auth.json";
import enDashboard from "./locales/en/dashboard.json";
import deCommon from "./locales/de/common.json";
import dePage from "./locales/de/page.json";
import deAuth from "./locales/de/auth.json";
import deDashboard from "./locales/de/dashboard.json";
import frCommon from "./locales/fr/common.json";
import frPage from "./locales/fr/page.json";
import frAuth from "./locales/fr/auth.json";
import frDashboard from "./locales/fr/dashboard.json";

const i18n = createAppI18n({
  resources: {
    en: { common: enCommon, page: enPage, auth: enAuth, dashboard: enDashboard },
    de: { common: deCommon, page: dePage, auth: deAuth, dashboard: deDashboard },
    fr: { common: frCommon, page: frPage, auth: frAuth, dashboard: frDashboard },
  },
  namespaces: ["common", "page", "auth", "dashboard"],
});

export default i18n;
