/**
 * Runs Reader + Designer on public Squarespace stores (no database needed)
 * and prints what the Designer found. Outputs go to LOCAL_OBJECT_DIR
 * (or S3 when configured) under dev/<host>/.
 * Usage: yarn design-store <url> [<url>...] [--no-ai]
 */
import { designFromSnapshot } from "../src/services/pipeline/designer/designer";
import { readSquarespace } from "../src/services/pipeline/sources/squarespace/reader";

const args = process.argv.slice(2);
const useAi = !args.includes("--no-ai");
const urls = args.filter((a) => !a.startsWith("--"));

(async () => {
  for (const raw of urls) {
    const url = /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
    const host = new URL(url).host;
    const started = Date.now();
    try {
      const snapshot = await readSquarespace(url, { mode: "preview" });
      const result = await designFromSnapshot(snapshot, `dev/${host}`, () => undefined, { useAi });
      const home = result.capture.pages.find((p) => p.role === "home")!;
      const settings = (result.theme.files["config/settings_data.json"] as any).current;
      console.log(
        [
          host,
          `v${snapshot.site.squarespaceVersion}`,
          `fonts ${home.fonts.heading.family || "?"} → ${settings.type_header_font}, ${home.fonts.body.family || "?"} → ${settings.type_body_font}`,
          `bg ${settings.color_schemes["scheme-1"].settings.background} text ${settings.color_schemes["scheme-1"].settings.text} btn ${settings.color_schemes["scheme-1"].settings.button}`,
          `logo ${home.header.logoUrl ? "img" : "text"} ${home.header.logoPosition}/${home.header.navPosition}`,
          `sections ${result.theme.sectionKinds.join(",")}`,
          `ai ${result.aiUsed ? "$" + result.aiCostUsd.toFixed(4) : "off"}`,
          `${((Date.now() - started) / 1000).toFixed(0)}s`,
        ].join(" | "),
      );
      for (const note of result.notes) console.log(`   · ${note}`);
    } catch (error) {
      console.log(`${host} | ERROR ${(error as Error).message}`);
    }
  }
})();
