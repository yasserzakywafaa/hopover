/**
 * Runs the Reader on public Squarespace stores and prints a summary.
 * Usage: yarn read-store <url> [<url>...] [--full] [--out=dir]
 */
import { mkdirSync, writeFileSync } from "fs";

import path from "path";
import { readSquarespace } from "../src/services/pipeline/sources/squarespace/reader";

const args = process.argv.slice(2);
const mode = args.includes("--full") ? "full" : "preview";
const outDir = args.find((a) => a.startsWith("--out="))?.slice(6);
const urls = args.filter((a) => !a.startsWith("--"));

(async () => {
  for (const raw of urls) {
    const url = /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
    try {
      const s = await readSquarespace(url, { mode });
      const p = s.products;
      console.log(
        [
          new URL(url).host,
          `v${s.site.squarespaceVersion ?? "?"}`,
          `${p.length} products`,
          `${p.reduce((n, x) => n + x.images.length, 0)} imgs (${p.reduce((n, x) => n + x.images.filter((i) => i.alt).length, 0)} alt)`,
          `${p.reduce((n, x) => n + x.variants.length, 0)} variants`,
          `${p.reduce((n, x) => n + x.reviews.length, 0)} reviews`,
          `pages: ${s.pages.map((pg) => pg.role).join(",")}`,
          `${s.urls.length} urls`,
          `${s.stats.requests} req`,
          `${(s.stats.durationMs / 1000).toFixed(1)}s`,
          `flags: ${s.flags.map((f) => f.code).join(",") || "-"}`,
        ].join(" | "),
      );
      if (outDir) {
        mkdirSync(outDir, { recursive: true });
        writeFileSync(path.join(outDir, `${new URL(url).host}.json`), JSON.stringify(s, null, 2));
      }
    } catch (error) {
      console.log(`${raw} | ERROR ${(error as Error).message}`);
    }
  }
})();
