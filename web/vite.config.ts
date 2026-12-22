import { defineConfig, loadEnv } from "vite";

import path from "node:path";
import {
  REACT_ROUTER_DOM_ALIAS,
  prerenderGlobals,
} from "@yasserzakywafaa/client-core/web/framework/vite";
import { reactRouter } from "@react-router/dev/vite";
import { normalizeMeasurementId } from "./src/shared/utils/measurementId";
import { resolveAppUrl, siteVerificationToken } from "./src/application/shared/buildEnv";

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "REACT_APP_");

  if (command === "build") {
    // GA4 is loaded by <Analytics> (client-core); only its status is logged here.
    const measurementId = normalizeMeasurementId(env.REACT_APP_GOOGLE_ANALYTICS_ID);
    const ga =
      env.REACT_APP_ENV === "production" && measurementId
        ? measurementId
        : `off (needs REACT_APP_ENV=production and a G- REACT_APP_GOOGLE_ANALYTICS_ID)`;
    const verification = siteVerificationToken(env.REACT_APP_GOOGLE_SITE_VERIFICATION);
    console.log(
      `[seo] Site ${resolveAppUrl(env)} · Search Console tag: ${verification ? "on" : "off (no token)"} · GA4: ${ga}`,
    );
  }

  return {
    plugins: [
      prerenderGlobals(["@yasserzakywafaa/client-core"]),
      reactRouter(),
    ],
    // Emotion's css prop (was @vitejs/plugin-react's jsxImportSource).
    oxc: {
      jsx: { importSource: "@emotion/react" },
    },
    optimizeDeps: {
      include: ["@emotion/styled", "@emotion/react"],
    },
    ssr: {
      // Bundled into the server build (prerenderGlobals adds client-core):
      // react-syntax-highlighter's "esm" files aren't marked as ES modules
      // for Node.
      noExternal: ["react-syntax-highlighter"],
    },
    server: {
      port: Number(env.REACT_APP_PORT || 1600),
    },
    envPrefix: "REACT_APP_",
    // Date-dependent markup renders the build date until hydrated (useNow).
    define: {
      __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
    },
    resolve: {
      alias: {
        src: path.resolve(__dirname, "src"),
        // Vercel's file tracing misses react-router-dom's CommonJS deps.
        ...REACT_ROUTER_DOM_ALIAS,
      },
    },
  };
});
