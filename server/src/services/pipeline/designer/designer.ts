import { CaptureTarget, captureSite } from "./capture";
import { getObject, putJson } from "../../storage/objectStore";

import { DesignCapture } from "./types";
import { Snapshot } from "../snapshot";
import { ThemeFiles, buildDawnTheme } from "./dawnTheme";
import { classifySection } from "./classify";
import { isAiConfigured } from "../../ai/openRouter";
import { reviewSections } from "./aiReview";

export interface DesignResult {
  capture: DesignCapture;
  theme: ThemeFiles;
  aiCostUsd: number;
  aiUsed: boolean;
  notes: string[];
}

/** Pages the Designer renders: brief §5 (home, shop, product, about; cart/blog come with the full move). */
export const designTargets = (snapshot: Snapshot): CaptureTarget[] => {
  const targets: CaptureTarget[] = [];
  const byRole = (role: string) => snapshot.pages.find((p) => p.role === role);
  for (const role of ["home", "shop"]) {
    const page = byRole(role);
    if (page) targets.push({ role, url: page.sourceUrl });
  }
  if (snapshot.products[0]) targets.push({ role: "product", url: snapshot.products[0].sourceUrl });
  const about = byRole("about");
  if (about) targets.push({ role: "about", url: about.sourceUrl });
  // A couple more content pages from the menu get their own page templates.
  const extra = snapshot.pages.filter((p) => p.role === "page" && !/contact|cart|search|account|login|privacy|terms|policy/i.test(p.sourceUrl)).slice(0, 2);
  extra.forEach((p, i) => targets.push({ role: `page${i + 1}`, url: p.sourceUrl }));
  return targets;
};

export const designFromSnapshot = async (
  snapshot: Snapshot,
  storagePrefix: string,
  log: (message: string, extra?: Record<string, unknown>) => void = () => undefined,
  {
    useAi = true,
    onProgress,
  }: { useAi?: boolean; onProgress?: (done: number, total: number, label: string) => void | Promise<void> } = {},
): Promise<DesignResult> => {
  const targets = designTargets(snapshot);
  // Capturing pages is most of the work; then the AI review and the theme.
  const total = targets.length + 2;
  const capture = await captureSite(snapshot.sourceUrl, targets, storagePrefix, log, (done, role) =>
    onProgress?.(done, total, `capture:${role}`),
  );
  await onProgress?.(targets.length, total, "review");

  for (const page of capture.pages) {
    page.sections.forEach((section, i) => (section.kind = classifySection(section, i === 0)));
  }

  const notes: string[] = [];
  let aiCostUsd = 0;
  let aiUsed = false;
  const home = capture.pages.find((p) => p.role === "home");
  if (useAi && home && home.sections.length && isAiConfigured()) {
    try {
      const review = await reviewSections(home, await getObject(home.screenshots.desktop));
      aiCostUsd = review.costUsd;
      aiUsed = true;
      for (const correction of review.corrections) {
        const section = home.sections.find((s) => s.index === correction.index);
        if (section) section.kind = correction.kind;
      }
      notes.push(...review.notes);
      log("ai review", { corrections: review.corrections.length, costUsd: review.costUsd });
    } catch (error) {
      notes.push(`AI review skipped: ${(error as Error).message}`);
      log("ai review skipped", { error: (error as Error).message });
    }
  }

  await onProgress?.(targets.length + 1, total, "theme");
  // Product grids point at "@featured": the Mover picks (or builds) that collection once products are in.
  const theme = buildDawnTheme(capture);
  notes.push(...theme.notes);

  await putJson(`${storagePrefix}/design.json`, capture);
  for (const [path, content] of Object.entries(theme.files)) {
    await putJson(`${storagePrefix}/theme/${path}`, content);
  }
  await putJson(`${storagePrefix}/theme/manifest.json`, {
    theme: theme.theme,
    files: Object.keys(theme.files),
    images: theme.images,
    sectionKinds: theme.sectionKinds,
    pageTemplates: theme.pageTemplates,
    homeGrid: theme.homeGrid,
    notes,
  });

  return { capture, theme, aiCostUsd, aiUsed, notes };
};

export const loadSnapshot = async (key: string): Promise<Snapshot> =>
  JSON.parse((await getObject(key)).toString("utf8")) as Snapshot;
