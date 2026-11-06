import { Theme } from "@mui/material";
import type { SystemStyleObject } from "@mui/system";

import { ORGANIZATION_ID } from "src/shared/utils/schemaOrg";
import { PREVIEW_SECTION_ID } from "src/components/shared/ApplicationBar/ApplicationBar";
import { ReactNode } from "react";
import { fontMono } from "src/application/shared/themes";
import { routes } from "src/application/routes";

/*
 * The one project-specific file of the blog: the look, where the call to action
 * goes and who publishes. Every other file in this folder is shared as is with
 * the boilerplate (reactjs-rn-nodejs-boilerplate), so copy updates over
 * unchanged and edit only this one.
 */

/** Hopover: the call to action under each post opens the free-preview form. */
export const blogCtaPath = (localizedPath: (segment: string) => string) => `${localizedPath(routes.features)}#${PREVIEW_SECTION_ID}`;

/** The publisher in the posts' JSON-LD: Hopover's Organization node. */
export const blogPublisher = (): object => ({ "@id": ORGANIZATION_ID });

export { fontMono };

/** Small uppercase mono text (dates, tags, section labels): Hopover's `label` style. */
export const labelSx: SystemStyleObject<Theme> = {
  fontFamily: fontMono,
  fontSize: 12,
  fontWeight: 400,
  lineHeight: 1.4,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "text.secondary",
};

/** Mirror arrows in right-to-left languages. */
export const flipInRtl = (theme: Theme): SystemStyleObject<Theme> => (theme.direction === "rtl" ? { transform: "scaleX(-1)" } : {});

/**
 * Hopover already defines the CSS variables the blog uses (--line, --red,
 * --pad, …) for the whole site, and the page shell draws the frame, so nothing
 * to add here.
 */
const BlogTheme = ({ children }: { children: ReactNode }) => <>{children}</>;

export default BlogTheme;
