import { PipelineStep, StepError } from "../types";

import { RobotsDisallowedError } from "../http/politeFetch";
import { setSummary } from "../../moves/moveService";
import { summarizeSnapshot } from "../summary";
import { putJson } from "../../storage/objectStore";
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

    if (!snapshot.products.length) {
      throw new StepError("No products found on the public site", false);
    }

    const key = `moves/${move._id.toHexString()}/snapshot-${snapshot.mode}.json`;
    await putJson(key, snapshot);
    await setSummary(move._id, summarizeSnapshot(snapshot));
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
