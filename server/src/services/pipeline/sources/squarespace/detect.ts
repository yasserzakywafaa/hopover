import { politeFetch } from "../../http/politeFetch";

export interface SquarespaceDetection {
  isSquarespace: boolean;
  version?: "7.0" | "7.1";
  finalUrl: string;
}

/**
 * Squarespace pages carry `Static.SQUARESPACE_CONTEXT`, assets on
 * static1.squarespace.com and a generator meta tag. 7.1 sites expose
 * `templateVersion: "7.1"` in the context and use Fluid Engine markup.
 */
export const detectSquarespaceFromHtml = (html: string): Omit<SquarespaceDetection, "finalUrl"> => {
  const isSquarespace =
    /Static\.SQUARESPACE_CONTEXT/.test(html) ||
    /static1\.squarespace\.com/.test(html) ||
    /<meta[^>]+generator[^>]+Squarespace/i.test(html);

  if (!isSquarespace) return { isSquarespace: false };

  // 7.0 sites report "7", 7.1 sites "7.1".
  const versionMatch = html.match(/"templateVersion"\s*:\s*"(7(?:\.[01])?)"/);
  if (versionMatch) return { isSquarespace, version: versionMatch[1] === "7.1" ? "7.1" : "7.0" };

  const isFluid = /fluid-engine|sqs-block-website-component|data-fluid-engine/.test(html);
  return { isSquarespace, version: isFluid ? "7.1" : "7.0" };
};

export const detectSquarespace = async (sourceUrl: string): Promise<SquarespaceDetection> => {
  const response = await politeFetch(sourceUrl);
  return { ...detectSquarespaceFromHtml(response.body), finalUrl: response.url };
};
