import { REQUIRED_SCOPES } from "../pipeline/mover/mover";
import { devStores, getAccessToken } from "./shopifyClient";
import { poolReport } from "./previewPool";
import { storesNamedIn } from "./storefrontPassword";
import { themeAccessPassword } from "./themeCli";

/** Can Hopover use this pool store? App token + scopes. Never returns secrets. */
export const checkStoreApp = async (shop: string) => {
  const { scopes } = await getAccessToken(shop);
  const missing = REQUIRED_SCOPES.filter((s) => !scopes.includes(s) && !(s.startsWith("read_") && scopes.includes(s.replace("read_", "write_"))));
  return { ok: true, missing };
};

export const previewPoolReport = () => poolReport(checkStoreApp, (shop) => Boolean(themeAccessPassword(shop)));

/** One line per pool store in the server log at startup (no secrets): what is still missing. */
export const logPoolReadiness = async () => {
  try {
    const stores = await previewPoolReport();
    console.log(`🏪 Preview pool: ${stores.filter((s) => s.ready).length}/${stores.length} stores ready`);
    for (const s of stores) {
      const app = s.app.ok ? (s.app.missing.length ? `app ⚠️ missing ${s.app.missing.join(",")}` : "app ✅") : "app ❌ not installed";
      console.log(
        `   ${s.ready ? "✅" : "⏳"} ${s.shop}: ${app} · theme access ${s.themeAccess ? "✅" : "❌ no password"} · storefront password ${s.storefrontPassword ? "✅" : "❌ no password"}`,
      );
    }
    // A password filed under a name that is not in SHOPIFY_DEV_STORES (typo, renamed or deleted store) is never used.
    const pool = new Set(devStores().map((d) => d.toLowerCase()));
    for (const variable of ["SHOPIFY_THEME_ACCESS_PASSWORDS", "SHOPIFY_DEV_STORE_PASSWORDS"]) {
      const strays = storesNamedIn(process.env[variable]).filter((d) => !pool.has(d));
      if (strays.length) console.log(`   ⚠️ ${variable} names stores that are not in SHOPIFY_DEV_STORES: ${strays.join(", ")}`);
    }
  } catch (error) {
    console.error("🏪 Preview pool check failed:", (error as Error).message);
  }
};
