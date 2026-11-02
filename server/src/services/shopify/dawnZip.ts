import { unzipSync, zipSync } from "fflate";

/**
 * Dawn as a ZIP Shopify's themeCreate can import. GitHub's archive wraps the
 * theme in a top-level folder ("dawn-main/"); Shopify wants layout/, config/,
 * sections/... at the root, so we re-pack it once and keep it in memory.
 */
const DAWN_SOURCE_URL = process.env.DAWN_ZIP_URL || "https://codeload.github.com/Shopify/dawn/zip/refs/heads/main";

let cached: Promise<Buffer> | undefined;

/** Strips the archive's top-level folder and keeps only theme directories. */
export const repackTheme = (archive: Uint8Array): Buffer => {
  const files = unzipSync(archive);
  const out: Record<string, Uint8Array> = {};
  const themeDirs = /^(assets|config|layout|locales|sections|snippets|templates|blocks)\//;
  for (const [path, content] of Object.entries(files)) {
    const inner = path.split("/").slice(1).join("/");
    if (!inner || inner.endsWith("/") || !themeDirs.test(inner)) continue;
    out[inner] = content;
  }
  if (!out["layout/theme.liquid"]) throw new Error("Dawn archive has no layout/theme.liquid");
  return Buffer.from(zipSync(out, { level: 6 }));
};

const build = async (): Promise<Buffer> => {
  const response = await fetch(DAWN_SOURCE_URL);
  if (!response.ok) throw new Error(`Dawn download failed (${response.status})`);
  return repackTheme(new Uint8Array(await response.arrayBuffer()));
};

export const getDawnZip = (): Promise<Buffer> => {
  cached ??= build().catch((error) => {
    cached = undefined;
    throw error;
  });
  return cached;
};
