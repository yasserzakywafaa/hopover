import { LocaleRedirect } from "@yasserzakywafaa/client-core/web/i18n";
import { localeConfig } from "src/i18n/localeConfig";

/** "/" sends visitors to their stored or detected locale (Vercel redirects it first). */
export default function LocaleRedirectRoute() {
  return <LocaleRedirect localeConfig={localeConfig} />;
}
