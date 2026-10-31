import { createAppI18n } from "@yasserzakywafaa/client-core/web/i18n";

import enCommon from "./locales/en/common.json";
import enPage from "./locales/en/page.json";
import deCommon from "./locales/de/common.json";
import dePage from "./locales/de/page.json";
import frCommon from "./locales/fr/common.json";
import frPage from "./locales/fr/page.json";

const i18n = createAppI18n({
  resources: {
    en: { common: enCommon, page: enPage },
    de: { common: deCommon, page: dePage },
    fr: { common: frCommon, page: frPage },
  },
  namespaces: ["common", "page"],
});

export default i18n;
