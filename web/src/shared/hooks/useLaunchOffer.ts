import { useEffect, useState } from "react";

import END_POINTS from "src/application/shared/endpoints";
import axios from "axios";
import { isPrerendering } from "@yasserzakywafaa/client-core/web";

/** GET /api/v1/promo/launch (FREE_LAUNCH.md): the first N Starter moves are free. */
export interface LaunchOffer {
  active: boolean;
  limit: number;
  claimed: number;
  remaining: number;
  freeMaxProducts: number;
  discountUsd: number;
}

// One request per page load, shared by the banner and the offer card.
let cached: Promise<LaunchOffer | null> | undefined;

const load = (fresh = false): Promise<LaunchOffer | null> => {
  if (!cached || fresh)
    cached = axios
      .get<LaunchOffer>(END_POINTS.PROMO.LAUNCH)
      .then(({ data }) => data)
      .catch(() => null);
  return cached;
};

/**
 * The live launch offer, or null while loading, off, or unreachable. Never during
 * prerender: a spot count baked into static HTML would go stale.
 */
export const useLaunchOffer = () => {
  const [offer, setOffer] = useState<LaunchOffer | null>(null);
  useEffect(() => {
    if (isPrerendering()) return;
    let alive = true;
    load().then((data) => alive && setOffer(data));
    return () => {
      alive = false;
    };
  }, []);
  const refresh = () => load(true).then((data) => setOffer(data));
  return { offer: offer?.active ? offer : null, refresh };
};
