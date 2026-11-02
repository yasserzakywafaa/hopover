import { PoliteResponse, politeFetch } from "../../http/politeFetch";

/** Per-read fetch wrapper: counts requests and caches responses for the run. */
export class ReadSession {
  requests = 0;
  /** True once robots.txt refused a ?format=json request (the default on Squarespace). */
  jsonBlockedByRobots = false;
  /** HTTP status of failed GETs (e.g. 401 for a password-protected page), by absolute URL. */
  readonly failedStatus = new Map<string, number>();
  private cache = new Map<string, Promise<PoliteResponse | null>>();

  constructor(public readonly origin: string) {}

  absolute(url: string): string {
    return new URL(url, this.origin).toString();
  }

  isInternal(url: string): boolean {
    try {
      return new URL(url, this.origin).host.replace(/^www\./, "") === new URL(this.origin).host.replace(/^www\./, "");
    } catch {
      return false;
    }
  }

  /** GET (robots respected). Returns null on 4xx/5xx/network errors. Robots errors propagate. */
  get(url: string, accept?: string): Promise<PoliteResponse | null> {
    const absolute = this.absolute(url);
    if (!this.cache.has(absolute)) {
      this.requests += 1;
      this.cache.set(
        absolute,
        politeFetch(absolute, { accept }).catch((error) => {
          if (error?.name === "RobotsDisallowedError") throw error;
          if (typeof error?.status === "number") this.failedStatus.set(absolute, error.status);
          return null;
        }),
      );
    }
    return this.cache.get(absolute)!;
  }

  /**
   * Squarespace's `?format=json` view. Brief §2b: a convenience only, "not
   * static", so every caller must have an HTML fallback.
   */
  async json<T = Record<string, any>>(url: string): Promise<T | null> {
    const target = new URL(this.absolute(url));
    target.searchParams.set("format", "json");
    let response: PoliteResponse | null;
    try {
      response = await this.get(target.toString(), "application/json");
    } catch (error) {
      // Squarespace's default robots.txt disallows ?format=json: respect it, use HTML.
      if ((error as Error)?.name === "RobotsDisallowedError") {
        this.jsonBlockedByRobots = true;
        return null;
      }
      throw error;
    }
    if (!response || !/json/.test(response.contentType)) return null;
    try {
      return JSON.parse(response.body) as T;
    } catch {
      return null;
    }
  }
}
