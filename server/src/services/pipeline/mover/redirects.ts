import { ShopifyError, assertNoUserErrors, shopifyGql } from "../../shopify/shopifyClient";

import { LinkMapper } from "./links";
import { Snapshot } from "../snapshot";

type Log = (message: string, extra?: Record<string, unknown>) => void;

export interface Redirect {
  path: string;
  target: string;
}

export interface RedirectPlan {
  redirects: Redirect[];
  /** Same-host URLs with no Shopify counterpart: not redirected (sending them all to "/" hurts SEO). */
  unmapped: string[];
}

const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");
/** Shopify rejects longer redirect paths. */
const MAX_PATH = 255;

/**
 * Which source URLs need a Shopify URL redirect: same host, no query string,
 * mapped somewhere, and the Shopify path differs from the old one. Pure.
 */
export const selectRedirects = (snapshot: Snapshot, mapLink: LinkMapper): RedirectPlan => {
  const host = bareHost(new URL(snapshot.sourceUrl).host);
  const seen = new Set<string>();
  const redirects: Redirect[] = [];
  const unmapped: string[] = [];
  for (const url of snapshot.urls) {
    let parsed: URL;
    try {
      parsed = new URL(url, snapshot.sourceUrl);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(parsed.protocol) || bareHost(parsed.host) !== host || parsed.search) continue;
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    const key = path.toLowerCase();
    if (path === "/" || seen.has(key)) continue;
    seen.add(key);
    const link = mapLink(parsed.href);
    if (link.kind === "external") continue;
    if (link.kind === "unmapped") {
      unmapped.push(url);
      continue;
    }
    if (link.href.toLowerCase() === key || path.length > MAX_PATH) continue;
    redirects.push({ path, target: link.href });
  }
  return { redirects, unmapped };
};

const existingRedirectPaths = async (shop: string) => {
  const paths = new Set<string>();
  let after: string | null = null;
  for (;;) {
    const data: any = await shopifyGql(
      shop,
      `query ($after: String) { urlRedirects(first: 250, after: $after) { nodes { path } pageInfo { hasNextPage endCursor } } }`,
      { after },
    );
    for (const n of data.urlRedirects.nodes) paths.add(String(n.path).replace(/\/+$/, "").toLowerCase());
    if (!data.urlRedirects.pageInfo.hasNextPage) return paths;
    after = data.urlRedirects.pageInfo.endCursor;
  }
};

const csvCell = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
export const redirectsCsv = (redirects: Redirect[]) =>
  ["Redirect from,Redirect to", ...redirects.map((r) => `${csvCell(r.path)},${csvCell(r.target)}`)].join("\n") + "\n";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Bulk import: CSV → staged upload → urlRedirectImportCreate → Submit → poll. Returns created count. */
const importRedirects = async (shop: string, redirects: Redirect[], log: Log) => {
  const csv = redirectsCsv(redirects);
  const staged = await shopifyGql(
    shop,
    `mutation ($input: [StagedUploadInput!]!) {
       stagedUploadsCreate(input: $input) { stagedTargets { url resourceUrl parameters { name value } } userErrors { field message } }
     }`,
    { input: [{ resource: "URL_REDIRECT_IMPORT", filename: "hopover-redirects.csv", mimeType: "text/csv", httpMethod: "POST", fileSize: String(Buffer.byteLength(csv)) }] },
  );
  assertNoUserErrors("stagedUploadsCreate", staged.stagedUploadsCreate.userErrors);
  const target = staged.stagedUploadsCreate.stagedTargets[0];
  const form = new FormData();
  for (const { name, value } of target.parameters) form.append(name, value);
  form.append("file", new Blob([csv], { type: "text/csv" }), "hopover-redirects.csv");
  const upload = await fetch(target.url, { method: "POST", body: form });
  if (!upload.ok) throw new ShopifyError(`Redirect CSV upload failed (${upload.status}): ${(await upload.text()).slice(0, 300)}`);
  const key = target.parameters.find((p: { name: string }) => p.name === "key")?.value;
  // For POST targets Shopify returns the bucket root as resourceUrl; the file lives at root + key.
  const resourceUrl = key && (!target.resourceUrl || target.resourceUrl.endsWith("/")) ? `${target.url.replace(/\/$/, "")}/${key}` : target.resourceUrl;

  const created = await shopifyGql(
    shop,
    `mutation ($url: URL!) { urlRedirectImportCreate(url: $url) { urlRedirectImport { id } userErrors { field message } } }`,
    { url: resourceUrl },
  );
  assertNoUserErrors("urlRedirectImportCreate", created.urlRedirectImportCreate.userErrors);
  const id = created.urlRedirectImportCreate.urlRedirectImport.id as string;
  const submitted = await shopifyGql(shop, `mutation ($id: ID!) { urlRedirectImportSubmit(id: $id) { userErrors { field message } } }`, { id });
  assertNoUserErrors("urlRedirectImportSubmit", submitted.urlRedirectImportSubmit.userErrors);
  for (let i = 0; i < 120; i++) {
    const status = await shopifyGql(shop, `query ($id: ID!) { urlRedirectImport(id: $id) { finished createdCount updatedCount failedCount } }`, { id });
    const job = status.urlRedirectImport;
    if (job.finished) {
      log("redirect import finished", { created: job.createdCount, updated: job.updatedCount, failed: job.failedCount });
      return Number(job.createdCount ?? 0) + Number(job.updatedCount ?? 0);
    }
    await sleep(2000);
  }
  throw new ShopifyError("Redirect import did not finish in time");
};

const createOneByOne = async (shop: string, redirects: Redirect[], log: Log) => {
  let created = 0;
  for (const redirect of redirects) {
    const data = await shopifyGql(
      shop,
      `mutation ($r: UrlRedirectInput!) { urlRedirectCreate(urlRedirect: $r) { urlRedirect { id } userErrors { field message code } } }`,
      { r: redirect },
    );
    const errors = data.urlRedirectCreate.userErrors;
    if (errors?.length) log("redirect skipped", { ...redirect, errors });
    else created++;
    await sleep(100); // stay well under the cost budget on long lists
  }
  return created;
};

/** Creates the redirects Shopify does not have yet. */
export const applyRedirects = async (shop: string, redirects: Redirect[], log: Log) => {
  const existing = await existingRedirectPaths(shop);
  const todo = redirects.filter((r) => !existing.has(r.path.toLowerCase()));
  let created = 0;
  if (todo.length > 50) {
    try {
      created = await importRedirects(shop, todo, log);
    } catch (error) {
      log("redirect import failed, creating one by one", { error: (error as Error).message });
      const now = await existingRedirectPaths(shop);
      created = await createOneByOne(shop, todo.filter((r) => !now.has(r.path.toLowerCase())), log);
    }
  } else if (todo.length) {
    created = await createOneByOne(shop, todo, log);
  }
  return { created, existing: redirects.length - todo.length };
};

export const moveRedirects = async (shop: string, snapshot: Snapshot, mapLink: LinkMapper, log: Log) => {
  const plan = selectRedirects(snapshot, mapLink);
  const result = await applyRedirects(shop, plan.redirects, log);
  log("redirects moved", { planned: plan.redirects.length, ...result, unmapped: plan.unmapped.length, unmappedSample: plan.unmapped.slice(0, 10) });
  return { ...result, planned: plan.redirects.length, unmapped: plan.unmapped.length };
};
