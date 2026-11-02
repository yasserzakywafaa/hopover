import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";

import { execFile } from "child_process";
import { getDawnZip } from "./dawnZip";
import { unzipSync } from "fflate";

/**
 * Theme upload through the official Shopify CLI with a Theme Access password
 * (shptka_…). Admin API apps need a Shopify exemption to write themes; Theme
 * Access is Shopify's sanctioned route for tools that push themes.
 * https://shopify.dev/docs/storefronts/themes/tools/theme-access
 */

const CLI = path.join(__dirname, "../../../node_modules/.bin/shopify");

export const themeAccessPassword = (shop: string): string | undefined => {
  // One password per store: SHOPIFY_THEME_ACCESS_PASSWORDS="store1.myshopify.com=shptka_…,store2…=…"
  // or SHOPIFY_THEME_ACCESS_PASSWORD for a pool of one.
  const perStore = (process.env.SHOPIFY_THEME_ACCESS_PASSWORDS ?? "")
    .split(",")
    .map((pair) => pair.trim().split("="))
    .find(([domain]) => domain === shop)?.[1];
  return perStore || process.env.SHOPIFY_THEME_ACCESS_PASSWORD || undefined;
};

const run = (args: string[], env: Record<string, string>, timeoutMs: number) =>
  new Promise<string>((resolve, reject) => {
    execFile(
      process.execPath,
      [CLI, ...args],
      {
        timeout: timeoutMs,
        maxBuffer: 20 * 1024 * 1024,
        // Secrets go through env, never argv (argv is visible in the process list).
        env: { ...process.env, ...env, CI: "1", SHOPIFY_CLI_NO_ANALYTICS: "1", NO_COLOR: "1" },
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = `${stderr || ""}\n${stdout || ""}`.replace(/shptka_[A-Za-z0-9]+/g, "shptka_***").trim().slice(-800);
          reject(new Error(`shopify ${args.slice(0, 2).join(" ")} failed: ${detail || error.message}`));
        } else resolve(stdout);
      },
    );
  });

/**
 * Writes Dawn plus our files to a temp folder, pushes it as a new
 * unpublished theme, then publishes it. Returns the theme id.
 */
export const pushThemeWithCli = async (
  shop: string,
  password: string,
  themeName: string,
  overrides: Record<string, string>,
  heartbeat?: () => Promise<void>,
): Promise<string> => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "hopover-theme-"));
  const beat = heartbeat ? setInterval(() => void heartbeat().catch(() => undefined), 60_000) : undefined;
  try {
    const files = unzipSync(new Uint8Array(await getDawnZip()));
    for (const [file, content] of Object.entries(files)) {
      await fs.mkdir(path.dirname(path.join(dir, file)), { recursive: true });
      await fs.writeFile(path.join(dir, file), content);
    }
    for (const [file, content] of Object.entries(overrides)) {
      await fs.mkdir(path.dirname(path.join(dir, file)), { recursive: true });
      await fs.writeFile(path.join(dir, file), content);
    }

    const env = { SHOPIFY_CLI_THEME_TOKEN: password, SHOPIFY_FLAG_STORE: shop };
    const out = await run(["theme", "push", "--path", dir, "--unpublished", "--theme", themeName, "--json"], env, 10 * 60_000);
    const json = JSON.parse(out.slice(out.indexOf("{")));
    const id = json?.theme?.id;
    if (!id) throw new Error(`theme push gave no theme id: ${out.slice(0, 300)}`);

    await run(["theme", "publish", "--theme", String(id), "--force"], env, 2 * 60_000);
    return String(id);
  } finally {
    if (beat) clearInterval(beat);
    await fs.rm(dir, { recursive: true, force: true });
  }
};
