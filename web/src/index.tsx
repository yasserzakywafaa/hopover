import "./i18n/init"; // Initialize i18n before anything renders
import "./application/shared/axiosConfig"; // Initialize Axios interceptors

import App from "./application/App";
import { CacheProvider } from "@emotion/react";
import createCache from "@emotion/cache";
import { createRoot } from "react-dom/client";
import { isPrerendering } from "@yasserzakywafaa/client-core/web";

// --- CSP Nonce Handling for MUI ---
const nonce = document.querySelector<HTMLMetaElement>(
  'meta[name="csp-nonce"]',
)?.content;

if (!nonce) {
  console.warn("CSP Nonce meta tag not found. MUI styles might be blocked.");
}

const cache = createCache({
  key: "css",
  prepend: true,
  nonce: nonce,
  speedy: !isPrerendering(),
});
// --- End CSP Nonce Handling ---

const rootElement = document.getElementById("root");
if (rootElement) {
  const app = (
    <CacheProvider value={cache}>
      <App />
    </CacheProvider>
  );

  createRoot(rootElement).render(app);
} else {
  console.error("Failed to find the root element");
}
