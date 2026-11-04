import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";

import { execFile } from "child_process";
import { parseStorePasswords } from "./storefrontPassword";
import { getDawnZip } from "./dawnZip";
import { unzipSync } from "fflate";

/**
 * Theme upload through the official Shopify CLI with a Theme Access password
 * (shptka_…). Admin API apps need a Shopify exemption to write themes; Theme
 * Access is Shopify's sanctioned route for tools that push themes.
 * https://shopify.dev/docs/storefronts/themes/tools/theme-access
 */

const CLI = path.join(__dirname, "../../../node_modules/.bin/shopify");

/** A real Theme Access password; placeholders like "shptka_REPLACE_ME" or "TODO" count as not set. */
export const isThemeAccessPassword = (value: string | undefined): value is string => /^shptka_[A-Za-z0-9]{16,}$/.test(value?.trim() ?? "");

/** The store's Theme Access password from SHOPIFY_THEME_ACCESS_PASSWORDS, if it is a real one. */
export const themeAccessPassword = (shop: string, env: NodeJS.ProcessEnv = process.env): string | undefined => {
  const password = parseStorePasswords(env.SHOPIFY_THEME_ACCESS_PASSWORDS).get(shop.trim().toLowerCase());
  return isThemeAccessPassword(password) ? password : undefined;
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
 * Shopify's side failing for a moment (502/503/504, 429, a dropped connection):
 * worth another try. Anything else (bad password, rejected files) is not.
 */
export const isTransientShopifyError = (error: unknown): boolean =>
  /HTTP status (429|5\d\d)|\b(502|503|504) (Bad Gateway|Service Unavailable|Gateway Time-?out)|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|network (error|timeout)|Throttled/i.test(
    (error as Error)?.message ?? String(error),
  );

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs a CLI command, retrying Shopify's transient failures (3 tries: now, +3 s, +10 s). */
const runWithRetry = async (args: string[], env: Record<string, string>, timeoutMs: number, delays = [3_000, 10_000]) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run(args, env, timeoutMs);
    } catch (error) {
      if (attempt >= delays.length || !isTransientShopifyError(error)) throw error;
      console.log(`shopify ${args.slice(0, 2).join(" ")}: Shopify error, retrying in ${delays[attempt] / 1000}s`, { error: (error as Error).message.slice(0, 200) });
      await sleep(delays[attempt]);
    }
  }
};

export class ThemePushError extends Error {
  constructor(public readonly fileErrors: string[]) {
    super(`Shopify rejected theme files: ${fileErrors.join(" | ").slice(0, 600)}`);
  }
}

/** `--json` prints progress lines (one JSON object each) before the final result object. */
export const parsePushResult = (out: string): { theme?: { id?: number | string; errors?: Record<string, string[] | string> } } => {
  const lines = out.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("{"));
  for (const line of lines.reverse()) {
    try {
      const parsed = JSON.parse(line);
      if (parsed?.theme) return parsed;
    } catch {
      /* not a whole object on one line */
    }
  }
  const start = out.lastIndexOf('{"theme"');
  return start >= 0 ? JSON.parse(out.slice(start)) : {};
};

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
  publish = true,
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

    // Our own stylesheet (letter-spacing, uppercase buttons…) loads after Dawn's base.css.
    if (overrides["assets/hopover.css"]) {
      const layout = path.join(dir, "layout/theme.liquid");
      const liquid = await fs.readFile(layout, "utf8");
      if (!liquid.includes("hopover.css")) {
        await fs.writeFile(layout, liquid.replace("</head>", "    {{ 'hopover.css' | asset_url | stylesheet_tag }}\n  </head>"));
      }
    }

    const env = { SHOPIFY_CLI_THEME_TOKEN: password, SHOPIFY_FLAG_STORE: shop };
    const out = await runWithRetry(["theme", "push", "--path", dir, "--unpublished", "--theme", themeName, "--json"], env, 10 * 60_000);
    const json = parsePushResult(out);
    const id = json?.theme?.id;
    if (!id) throw new Error(`theme push gave no theme id: ${out.slice(0, 300)}`);
    // The CLI exits 0 even when Shopify rejects a file (e.g. an invalid font
    // handle drops all of settings_data.json). A half-uploaded theme must not go live.
    const errors = Object.entries(json.theme?.errors ?? {});
    if (errors.length) throw new ThemePushError(errors.map(([file, list]) => `${file}: ${([] as string[]).concat(list as string[]).join("; ")}`));

    // A merchant's own store keeps its live theme: the full move installs ours unpublished.
    if (publish) await runWithRetry(["theme", "publish", "--theme", String(id), "--force"], env, 2 * 60_000);
    return String(id);
  } finally {
    if (beat) clearInterval(beat);
    await fs.rm(dir, { recursive: true, force: true });
  }
};

/** Deletes themes through Theme Access (the Admin API's themeDelete needs Shopify's exemption). */
export const deleteThemesWithCli = async (shop: string, password: string, ids: string[]) => {
  const env = { SHOPIFY_CLI_THEME_TOKEN: password, SHOPIFY_FLAG_STORE: shop };
  for (const id of ids) {
    await run(["theme", "delete", "--theme", id.replace(/\D/g, ""), "--force"], env, 2 * 60_000);
  }
};
