import { PipelineStep, StepError } from "../types";

import { RobotsDisallowedError } from "../http/politeFetch";
import { setSummary } from "../../moves/moveService";
import { summarizeSnapshot } from "../summary";
import { PREVIEW_LIMITS } from "../sources/squarespace/reader";
import { getObject, putJson } from "../../storage/objectStore";
import { decryptSecret } from "../../security/secretBox";
import { mergeFullProducts } from "../sources/squarespace/fullProducts";
import { parseProductCsv } from "../sources/squarespace/productCsv";
import { readProductsFromApi } from "../sources/squarespace/commerceApi";
import { readSquarespace } from "../sources/squarespace/reader";

/** Reader (brief §4): public site → snapshot JSON in object storage. */
export const readerStep: PipelineStep = {
  name: "reader",
  run: async ({ move, log, progress }) => {
    let snapshot;
    try {
      snapshot = await readSquarespace(move.sourceUrl, {
        mode: move.tier === "preview" ? "preview" : "full",
        onProgress: progress,
      });
    } catch (error) {
      if (error instanceof RobotsDisallowedError) {
        return { outcome: "blocked", reason: "robots.txt disallows HopoverBot on this site" };
      }
      throw error;
    }

    // Full move: every product from the merchant's own export or API key (hidden ones too).
    const source = move.phase === "full" ? move.productSource : undefined;
    if (source?.kind === "api" && source.squarespaceApiKeyEnc) {
      await progress(0, 1, "productsApi");
      const full = await readProductsFromApi(decryptSecret(source.squarespaceApiKeyEnc), move.sourceUrl, (p) => void progress(0, 1, `productsApi:${p.read}`));
      snapshot = mergeFullProducts(snapshot, full);
      log("products from the Commerce API", { products: full.products.length, hidden: full.hidden });
    } else if (source?.kind === "csv" && source.csvKey) {
      const text = (await getObject(source.csvKey)).toString("utf8");
      const full = parseProductCsv(text, { currency: snapshot.site.currency, siteUrl: move.sourceUrl });
      snapshot = mergeFullProducts(snapshot, full);
      log("products from the CSV export", { products: full.products.length, hidden: full.hidden });
    }

    if (!snapshot.products.length) {
      throw new StepError("No products found on the public site", false);
    }

    const key = `moves/${move._id.toHexString()}/snapshot-${snapshot.mode}.json`;
    await putJson(key, snapshot);
    await setSummary(move._id, { ...summarizeSnapshot(snapshot), ...(snapshot.mode === "preview" ? { limits: { ...PREVIEW_LIMITS } } : {}) });
    log("snapshot saved", {
      key,
      products: snapshot.products.length,
      pages: snapshot.pages.filter((p) => p.role !== "blog_post").length,
      blogPosts: snapshot.pages.filter((p) => p.role === "blog_post").length,
      collections: snapshot.collections.length,
      urls: snapshot.urls.length,
      requests: snapshot.stats.requests,
      flags: snapshot.flags.map((f) => f.code),
    });

    return {
      outcome: "done",
      set: {
        snapshotKey: key,
        squarespaceVersion: snapshot.site.squarespaceVersion ?? move.squarespaceVersion,
        "metrics.storeSize": snapshot.products.length,
      } as never,
    };
  },
};
