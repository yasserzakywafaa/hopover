import { DESKTOP, MOBILE } from "../designer/capture";
import { Pixels, SAMPLE_WIDTH, VIEWPORTS, pageVisualScore } from "./fidelity";

import { Page } from "playwright-core";

export type Device = "desktop" | "mobile";

/**
 * Decodes both JPEGs in the browser (no native image library on the
 * server) and returns them downscaled to SAMPLE_WIDTH px wide, over the same
 * region: the top VIEWPORTS viewport heights, or less if either page is
 * shorter. Downscaling halves step by step so every source pixel counts.
 */
const SAMPLE_SCRIPT = `async ({ a, b, w, ratio, viewports }) => {
  const load = async (b64) => {
    const img = new Image();
    img.src = "data:image/jpeg;base64," + b64;
    await img.decode();
    return img;
  };
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  const scaledHeight = (img) => Math.floor((w * img.naturalHeight) / img.naturalWidth);
  const foldRows = Math.max(1, Math.round(w * ratio));
  const rows = Math.max(1, Math.min(foldRows * viewports, scaledHeight(ia), scaledHeight(ib)));
  const sample = (img) => {
    const sw = img.naturalWidth;
    let c = document.createElement("canvas");
    c.width = sw;
    c.height = Math.min(img.naturalHeight, Math.ceil((rows * sw) / w));
    c.getContext("2d").drawImage(img, 0, 0);
    while (c.width / 2 >= w * 2) {
      const n = document.createElement("canvas");
      n.width = Math.round(c.width / 2);
      n.height = Math.max(1, Math.round(c.height / 2));
      const ctx = n.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(c, 0, 0, n.width, n.height);
      c = n;
    }
    const out = document.createElement("canvas");
    out.width = w;
    out.height = rows;
    const ctx = out.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(c, 0, 0, c.width, c.height, 0, 0, w, rows);
    return Array.from(ctx.getImageData(0, 0, w, rows).data);
  };
  return { rows, foldRows, a: sample(ia), b: sample(ib) };
}`;

export const sampleScreenPair = async (page: Page, before: Buffer, after: Buffer, device: Device) => {
  const viewport = device === "desktop" ? DESKTOP : MOBILE;
  const fn = new Function(`return (${SAMPLE_SCRIPT})`)() as (arg: unknown) => Promise<unknown>;
  const result = (await page.evaluate(fn, {
    a: before.toString("base64"),
    b: after.toString("base64"),
    w: SAMPLE_WIDTH,
    ratio: viewport.height / viewport.width,
    viewports: VIEWPORTS,
  })) as { rows: number; foldRows: number; a: number[]; b: number[] };
  const px = (rgba: number[]): Pixels => ({ width: SAMPLE_WIDTH, height: result.rows, rgba });
  return { before: px(result.a), after: px(result.b), foldRows: result.foldRows };
};

/** Visual score 0–100 of one before/after pair (see fidelity.ts for the method). */
export const compareScreens = async (page: Page, before: Buffer, after: Buffer, device: Device) => {
  const sample = await sampleScreenPair(page, before, after, device);
  return pageVisualScore(sample.before, sample.after, sample.foldRows);
};
