import { useEffect, useState } from "react";

import END_POINTS from "src/application/shared/endpoints";
import axios from "axios";

/** A published post as the API sends it (see server toWebsitePost). Body is Markdown. */
export interface BlogPostSummary {
  language: string;
  slug: string;
  title: string;
  excerpt: string;
  tags: string[];
  author: string;
  publishedAt: string;
  updatedAt: string;
  readingMinutes: number;
  seoTitle?: string;
  seoDescription?: string;
}
export interface BlogPost extends BlogPostSummary {
  body: string;
}

type Loaded<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "notFound" } | { status: "error" };

/**
 * Where a page's data comes from, fastest first:
 * 1. the JSON the prerendered HTML carries (#blog-data), so the first paint already has the text;
 * 2. the posts the build hands the prerender browser (window.__PRERENDER_INJECTED.blog);
 * 3. the API, for posts published after the last build.
 */
export const EMBED_ID = "blog-data";

const fromEmbed = <T>(key: string): T | undefined => {
  try {
    const element = document.getElementById(EMBED_ID);
    const parsed = element?.textContent ? (JSON.parse(element.textContent) as { key: string; data: T }) : undefined;
    return parsed?.key === key ? parsed.data : undefined;
  } catch {
    return undefined;
  }
};

const fromBuild = (): BlogPost[] | undefined =>
  (window as unknown as { __PRERENDER_INJECTED?: { blog?: { posts?: BlogPost[] } } }).__PRERENDER_INJECTED?.blog?.posts;

const summary = ({ body: _body, ...rest }: BlogPost): BlogPostSummary => rest;

const useLoaded = <T>(key: string, initial: () => T | undefined | null, load: () => Promise<T | null>): Loaded<T> => {
  const [state, setState] = useState<{ key: string; value: Loaded<T> }>(() => {
    const data = initial();
    return { key, value: data === null ? { status: "notFound" } : data ? { status: "ready", data } : { status: "loading" } };
  });
  const current = state.key === key ? state.value : undefined;

  useEffect(() => {
    if (current && current.status !== "loading") return;
    let alive = true;
    const data = initial();
    if (data !== undefined) {
      setState({ key, value: data === null ? { status: "notFound" } : { status: "ready", data } });
      return;
    }
    load()
      .then((result) => alive && setState({ key, value: result === null ? { status: "notFound" } : { status: "ready", data: result } }))
      .catch(() => alive && setState({ key, value: { status: "error" } }));
    return () => {
      alive = false;
    };
  }, [key]);

  return current ?? { status: "loading" };
};

export const listKey = (language: string) => `list:${language}`;
export const postKey = (language: string, slug: string) => `post:${language}/${slug}`;

export const useBlogList = (language: string) =>
  useLoaded<BlogPostSummary[]>(
    listKey(language),
    () =>
      fromEmbed<BlogPostSummary[]>(listKey(language)) ??
      fromBuild()
        ?.filter((post) => post.language === language)
        .map(summary),
    async () => (await axios.get<{ posts: BlogPostSummary[] }>(END_POINTS.BLOG.POSTS(language))).data.posts,
  );

export const useBlogPost = (language: string, slug: string) =>
  useLoaded<BlogPost>(
    postKey(language, slug),
    () => {
      const embedded = fromEmbed<BlogPost>(postKey(language, slug));
      if (embedded) return embedded;
      const built = fromBuild();
      // During the build every published post is known, so a missing one is a 404.
      return built ? (built.find((post) => post.language === language && post.slug === slug) ?? null) : undefined;
    },
    async () => {
      try {
        return (await axios.get<{ post: BlogPost }>(END_POINTS.BLOG.POST(language, slug))).data.post;
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) return null;
        throw error;
      }
    },
  );

/** Puts the page's data in the HTML, so the static page and the app start from the same text. */
export const embedJson = (key: string, data: unknown) => ({ __html: JSON.stringify({ key, data }).replace(/</g, "\\u003c") });

export const formatDate = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(iso));
