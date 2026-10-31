import robotsParser from "robots-parser";

import CONFIG from "../../../config";

/** Brief §2b: name Hopover (by Swissli) with a contact URL. */
export const USER_AGENT = `HopoverBot/1.0 (+${CONFIG.APP_URL}/en/contact; Hopover by Swissli)`;

const MIN_INTERVAL_MS = 1000; // ≤ 1 request per second per host
const TIMEOUT_MS = 20_000;
const MAX_BYTES = 15 * 1024 * 1024;

export class RobotsDisallowedError extends Error {
  constructor(url: string) {
    super(`robots.txt disallows ${url}`);
    this.name = "RobotsDisallowedError";
  }
}

export class FetchFailedError extends Error {
  constructor(
    url: string,
    public readonly status?: number,
  ) {
    super(`Fetch failed (${status ?? "network"}) for ${url}`);
    this.name = "FetchFailedError";
  }
}

const lastRequestAt = new Map<string, number>();
const hostQueues = new Map<string, Promise<void>>();
const robotsCache = new Map<string, ReturnType<typeof robotsParser> | null>();

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Serialises requests per host and spaces them by MIN_INTERVAL_MS. */
const waitForTurn = async (host: string): Promise<void> => {
  const previous = hostQueues.get(host) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => (release = resolve));
  hostQueues.set(host, previous.then(() => current));
  await previous;
  const wait = (lastRequestAt.get(host) ?? 0) + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt.set(host, Date.now());
  // Release the next caller once this one has claimed its slot.
  release();
};

const rawFetch = async (url: string, accept: string) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: accept },
      redirect: "follow",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
};

const getRobots = async (origin: string) => {
  if (robotsCache.has(origin)) return robotsCache.get(origin) ?? null;
  const robotsUrl = `${origin}/robots.txt`;
  try {
    await waitForTurn(new URL(origin).host);
    const response = await rawFetch(robotsUrl, "text/plain");
    const robots = response.ok ? robotsParser(robotsUrl, await response.text()) : null;
    robotsCache.set(origin, robots);
    return robots;
  } catch {
    robotsCache.set(origin, null);
    return null;
  }
};

export interface PoliteResponse {
  url: string;
  status: number;
  contentType: string;
  body: string;
}

export interface PoliteFetchOptions {
  respectRobots?: boolean;
  accept?: string;
}

/** GET a public page: robots.txt respected, 1 req/s per host, clear User-Agent. */
export const politeFetch = async (
  url: string,
  { respectRobots = true, accept = "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8" }: PoliteFetchOptions = {},
): Promise<PoliteResponse> => {
  const parsed = new URL(url);

  if (respectRobots) {
    const robots = await getRobots(parsed.origin);
    if (robots && robots.isAllowed(url, "HopoverBot") === false) {
      throw new RobotsDisallowedError(url);
    }
  }

  await waitForTurn(parsed.host);
  let response: Response;
  try {
    response = await rawFetch(url, accept);
  } catch {
    throw new FetchFailedError(url);
  }
  if (!response.ok) throw new FetchFailedError(url, response.status);

  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) throw new FetchFailedError(url, 413);

  return {
    url: response.url,
    status: response.status,
    contentType: response.headers.get("content-type") ?? "",
    body: await response.text(),
  };
};

/** Downloads binary content (images) with the same politeness rules, robots aside (CDN). */
export const politeFetchBuffer = async (url: string): Promise<{ buffer: Buffer; contentType: string }> => {
  const parsed = new URL(url);
  await waitForTurn(parsed.host);
  const response = await rawFetch(url, "image/*,*/*;q=0.8");
  if (!response.ok) throw new FetchFailedError(url, response.status);
  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    contentType: response.headers.get("content-type") ?? "application/octet-stream",
  };
};
