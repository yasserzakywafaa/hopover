import { Fidelity, FidelityVisual } from "../../../models/types";
import { afterScreenKey, beforeScreenKey } from "./afterScreens";
import { buildChecks, StorefrontFacts } from "./storefront";

import { CapturedPage } from "../designer/types";
import { Snapshot } from "../snapshot";
import { buildFidelity } from "./fidelity";
import { chromium } from "playwright-core";
import { compareScreens } from "./visual";
import { getObject } from "../../storage/objectStore";

type Log = (message: string, extra?: Record<string, unknown>) => void;

/** Visual score of every captured page at both widths (pairs with a missing screenshot are skipped). */
export const scoreVisual = async (prefix: string, roles: string[], log: Log = () => undefined): Promise<FidelityVisual[]> => {
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    const page = await browser.newPage();
    const visual: FidelityVisual[] = [];
    for (const role of roles) {
      for (const device of ["desktop", "mobile"] as const) {
        try {
          const [before, after] = await Promise.all([
            getObject(beforeScreenKey(prefix, role, device)),
            getObject(afterScreenKey(prefix, role, device)),
          ]);
          visual.push({ role, device, score: await compareScreens(page, before, after, device) });
        } catch (error) {
          log(`no visual score for ${role} ${device}`, { error: String(error) });
        }
      }
    }
    return visual;
  } finally {
    await browser.close();
  }
};

/** The Checker's verdict: visual similarity + storefront checks → summary.fidelity. */
export const scoreFidelity = async (input: {
  prefix: string;
  roles: string[];
  facts: Record<string, StorefrontFacts>;
  design: CapturedPage[];
  snapshot: Pick<Snapshot, "navigation">;
  log?: Log;
}): Promise<Fidelity> => {
  const visual = await scoreVisual(input.prefix, input.roles, input.log);
  const checks = buildChecks({ facts: input.facts, design: input.design, snapshot: input.snapshot });
  return buildFidelity(visual, checks);
};
