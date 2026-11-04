#!/usr/bin/env node
/**
 * Creates dev stores for the Hopover preview pool (run on your own computer).
 *
 *   cd server && node scripts/create-preview-stores.mjs --count 10 [--start 1] [--prefix hopover-pool] [--org <id>] [--country CH]
 *
 * Needs Shopify CLI 4.8+ (this repo ships it in node_modules). The first run
 * opens the browser to log in to Shopify; the CLI keeps that session on your
 * computer only. Nothing is sent to Hopover's server and no secret is printed.
 *
 * After it runs, each store still needs three clicks (Shopify does not let a
 * script do them; see the checklist it prints), then the domains go into
 * SHOPIFY_DEV_STORES on Railway. GET /api/v1/admin/preview-stores shows which
 * stores are ready.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith("--") ? [...pairs, [arg.slice(2), all[i + 1]?.startsWith("--") ? "true" : all[i + 1] ?? "true"]] : pairs), []),
);
const count = Number(args.count ?? 5);
const start = Number(args.start ?? 1);
const prefix = args.prefix ?? "hopover-pool";
if (!Number.isInteger(count) || count < 1 || count > 50) throw new Error("--count must be 1–50");

const here = path.dirname(fileURLToPath(import.meta.url));
const localCli = path.join(here, "../node_modules/.bin/shopify");
const cli = existsSync(localCli) ? localCli : "shopify";

/** --json prints progress events (one JSON object per line), then the result (pretty-printed, several lines). */
const lastJson = (out) => {
  const rest = out
    .split("\n")
    .filter((line) => !/^\s*\{.*"type":"progress".*\}\s*$/.test(line))
    .join("\n");
  const start = rest.indexOf("{");
  if (start < 0) return undefined;
  try {
    return JSON.parse(rest.slice(start));
  } catch {
    return undefined;
  }
};

const created = [];
for (let n = start; n < start + count; n++) {
  const name = `${prefix}-${String(n).padStart(2, "0")}`;
  const flags = ["store", "create", "dev", "--name", name, "--plan", "basic", "--json"];
  if (args.org) flags.push("--organization-id", args.org);
  if (args.country) flags.push("--country", args.country);
  process.stdout.write(`Creating ${name} … `);
  try {
    // stdio: the browser login prompt (first run only) must reach your terminal.
    const out = execFileSync(cli, flags, { encoding: "utf8", stdio: ["inherit", "pipe", "inherit"] });
    const result = lastJson(out);
    if (!result?.store) throw new Error(result?.message ?? "no store in the CLI output");
    created.push(result.store);
    console.log(`✅ ${result.store.domain}`);
  } catch (error) {
    console.log(`❌ ${error.message.split("\n")[0]}`);
  }
}

if (!created.length) process.exit(1);

console.log(`\n${created.length} store(s) created. For EACH store, in its admin:\n`);
for (const store of created) {
  const admin = store.adminUrl ?? `https://${store.domain}/admin`;
  console.log(`■ ${store.domain}`);
  console.log(`  1. Install the Hopover app: Dev Dashboard → Apps → Hopover → Install app → pick ${store.name}`);
  console.log(`  2. Install Theme Access, create a password for Hopover (it is emailed as shptka_…): ${admin}/apps → "Theme Access"`);
  console.log(`  3. Set this store's own storefront password (any value you like, no commas): ${admin}/online_store/preferences`);
  console.log("");
}
console.log("Then on Railway (hopover-api → Variables):");
console.log(`  SHOPIFY_DEV_STORES             add: ${created.map((s) => s.domain).join(",")}`);
console.log(`  SHOPIFY_THEME_ACCESS_PASSWORDS add: ${created.map((s) => `${s.domain}=shptka_…`).join(",")}`);
console.log(`  SHOPIFY_DEV_STORE_PASSWORDS    add: ${created.map((s) => `${s.domain}=<its storefront password>`).join(",")}`);
console.log("\nCheck: GET /api/v1/admin/preview-stores (admin key) lists every store as ready.");
