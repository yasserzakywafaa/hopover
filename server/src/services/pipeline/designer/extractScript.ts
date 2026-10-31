/**
 * Runs inside the rendered page (Playwright `page.evaluate`). Plain JS on
 * purpose: the server's tsconfig has no DOM lib. Returns everything the
 * mapper needs except screenshots.
 */
export const EXTRACT_SCRIPT = String.raw`(() => {
  const css = (el, prop) => (el ? getComputedStyle(el)[prop] : "");
  const isTransparent = (c) => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
  const bgOf = (el) => {
    let node = el;
    while (node && node !== document.documentElement) {
      const c = css(node, "backgroundColor");
      if (!isTransparent(c)) return c;
      node = node.parentElement;
    }
    const html = css(document.documentElement, "backgroundColor");
    return isTransparent(html) ? "rgb(255, 255, 255)" : html;
  };
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0";
  };
  const first = (selectors) => {
    for (const s of selectors) {
      const found = [...document.querySelectorAll(s)].find(visible);
      if (found) return found;
    }
    return null;
  };
  const font = (el) => el ? {
    family: (css(el, "fontFamily").split(",")[0] || "").replace(/["']/g, "").trim(),
    weight: Number(css(el, "fontWeight")) || 400,
    letterSpacing: css(el, "letterSpacing"),
    textTransform: css(el, "textTransform"),
    sizePx: parseFloat(css(el, "fontSize")) || undefined,
  } : { family: "", weight: 400 };
  const text = (el) => (el ? (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim() : "");
  const abs = (u) => { try { return new URL(u, location.href).toString(); } catch (e) { return ""; } };
  const imgSrc = (img) => img.currentSrc || img.getAttribute("data-src") || img.getAttribute("data-image") || img.src || "";

  const header = first(["header#header", "header.Header", "#header", "header", ".header"]);
  const footer = first(["footer#footer-sections", "footer.Footer", "#footer", "footer", ".footer"]);
  const h1 = first(["main h1", "#sections h1", "h1"]);
  const h2 = first(["main h2", "#sections h2", "h2"]) || h1;
  const bodyText = first(["main p", "#sections p", ".sqs-block-content p", "p"]);
  const navLink = header && first(["header .header-nav-item a", "header nav a", "#mainNavigation a"]);
  const button = first([".sqs-button-element--primary", ".sqs-block-button-element", ".sqs-editable-button", "a.btn", "button[type=submit]", ".button"]);
  const link = first(["main p a", "#sections p a", "p a"]);

  // Header layout
  const logoImg = header && first(["header .header-title-logo img", "header .site-title img", "header #logoImage img", "header .logo img", "header img"]);
  const titleEl = header && first(["header .header-title-text", "header .site-title", "header #site-title", "header .Header-branding"]);
  const brand = logoImg || titleEl;
  const hr = header ? header.getBoundingClientRect() : { width: innerWidth, height: 0, left: 0, top: 0 };
  const br = brand ? brand.getBoundingClientRect() : null;
  const centre = (r) => r.left + r.width / 2;
  const logoPosition = br && Math.abs(centre(br) - (hr.left + hr.width / 2)) < hr.width * 0.12 ? "center" : "left";
  const navEl = header && first(["header .header-nav", "header nav", "#mainNavigation"]);
  let navPosition = "hidden";
  if (navEl && visible(navEl) && br) {
    const nr = navEl.getBoundingClientRect();
    if (nr.top > br.bottom - 4) navPosition = "below";
    else if (Math.abs(centre(nr) - (hr.left + hr.width / 2)) < hr.width * 0.12) navPosition = "center";
    else navPosition = "right";
  }
  const announcementEl = first([".sqs-announcement-bar-text", ".header-announcement-bar-wrapper", "#announcement-bar-text-inner-id"]);

  // Sections
  const sectionNodes = (() => {
    const lists = [
      "#sections > section",
      "#sections > .page-section",
      "section.page-section",
      ".Index-page",
      ".Main-content .sqs-layout > .row",
      "main .sqs-layout > .row",
      "article .sqs-layout > .row",
      "main > section",
      "main > div > section",
    ];
    for (const s of lists) {
      const nodes = [...document.querySelectorAll(s)].filter((n) => visible(n) && n.getBoundingClientRect().height > 60);
      if (nodes.length) return nodes;
    }
    const main = document.querySelector("main") || document.body;
    return [...main.children].filter((n) => visible(n) && n.getBoundingClientRect().height > 60);
  })();

  // Describe a region made of one or more elements (a section, or a band of blocks inside one).
  const describe = (els, index) => {
    const rects = els.map((e) => e.getBoundingClientRect());
    const r = {
      left: Math.min(...rects.map((x) => x.left)),
      top: Math.min(...rects.map((x) => x.top)),
      right: Math.max(...rects.map((x) => x.right)),
      bottom: Math.max(...rects.map((x) => x.bottom)),
    };
    r.width = r.right - r.left; r.height = r.bottom - r.top;
    const all = (sel) => els.flatMap((e) => (e.matches && e.matches(sel) ? [e] : []).concat([...e.querySelectorAll(sel)]));
    const node = els[0];
    const bgImageCss = els.length === 1 ? css(node, "backgroundImage") : "none";
    let backgroundImage = /url\(/.test(bgImageCss) ? abs(bgImageCss.replace(/^url\(["']?|["']?\)$/g, "")) : undefined;
    const imgs = all("img").filter(visible);
    if (!backgroundImage) {
      const cover = all(".section-background img, .section-background-content img, .Index-page-image img, .banner-thumbnail-wrapper img")[0];
      const big = cover || imgs.find((img) => {
        const ir = img.getBoundingClientRect();
        return ir.width > r.width * 0.9 && ir.height > r.height * 0.7;
      });
      if (big) backgroundImage = abs(imgSrc(big));
    }
    // 7.1 gives every section a .section-background layer; only count it when it holds media.
    const bgMedia = all(".section-background, .section-background-content, .sqs-video-background, .section-background-video, .banner-thumbnail-wrapper")
      .find((el) => el.querySelector("img, video, [data-image], .sqs-video-background, iframe"));
    if (!backgroundImage && bgMedia) {
      const poster = bgMedia.querySelector("video[poster]");
      const anyImg = bgMedia.querySelector("img");
      const dataImg = bgMedia.querySelector("[data-image]");
      backgroundImage = abs((poster && poster.getAttribute("poster")) || (anyImg && imgSrc(anyImg)) || (dataImg && dataImg.getAttribute("data-image")) || "") || undefined;
    }
    const hasBackgroundMedia = !!bgMedia && bgMedia.getBoundingClientRect().height > r.height * 0.6;
    const contentImgs = imgs
      .map((img) => ({ img, ir: img.getBoundingClientRect() }))
      .filter(({ img, ir }) => ir.width > 60 && ir.height > 60 && abs(imgSrc(img)) !== backgroundImage);
    const images = contentImgs.slice(0, 12).map(({ img, ir }) => ({ url: abs(imgSrc(img)), alt: img.alt || undefined, widthRatio: Math.round((ir.width / Math.max(1, r.width)) * 100) / 100 }));
    const rowTops = new Set(contentImgs.map(({ ir }) => Math.round(ir.top / 40)));
    const columns = contentImgs.length ? Math.max(1, Math.round(contentImgs.length / Math.max(1, rowTops.size))) : 1;
    const headings = all("h1, h2, h3").filter(visible).map(text).filter(Boolean).slice(0, 8);
    const paragraphs = all("p").filter(visible).map(text).filter((t) => t.length > 2).slice(0, 8);
    const buttons = all("a.sqs-block-button-element, a.sqs-button-element--primary, a.sqs-button-element--secondary, a.btn, .sqs-block-button a, a[class*=button]")
      .filter(visible).map((a) => ({ label: text(a), href: abs(a.getAttribute("href") || "") })).filter((b) => b.label).slice(0, 4);
    const productLinks = new Set(all("a[href]").map((a) => a.getAttribute("href") || "").filter((h) => /\/p\/[^/]+/.test(h))).size
      + all(".ProductList-item, .product-list-item, .summary-item .summary-price, .sqs-block-product, .product-block").length;
    const firstText = all("h1, h2, h3, p")[0];
    return {
      index,
      top: Math.round(r.top + scrollY),
      height: Math.round(r.height),
      background: bgOf(node),
      backgroundImage,
      hasBackgroundMedia,
      headings,
      paragraphs,
      buttons,
      images,
      hasEmailForm: all("input[type=email], .newsletter-form, .newsletter-block").length > 0,
      hasAccordion: all(".accordion-block, .accordion-items-container, details").length > 0,
      productLinks,
      hasVideo: all("video, .sqs-video-wrapper, iframe[src*=youtube], iframe[src*=vimeo], .video-block").length > 0,
      textAlign: firstText ? css(firstText, "textAlign") : "left",
      columns,
      kind: "rich_text",
    };
  };

  // Fluid Engine (7.1) and long 7.0 pages often put everything in one section:
  // split tall sections into bands of blocks separated by gaps or rules.
  const bands = (node) => {
    const rows = [...node.querySelectorAll(".sqs-layout > .row")]
      .filter((row) => visible(row) && row.getBoundingClientRect().height > 60 && !row.parentElement.closest(".row"));
    if (rows.length > 1) return rows.map((row) => [row]);
    const blocks = [...node.querySelectorAll(".fe-block, .sqs-block")]
      .filter((b) => visible(b) && !b.parentElement.closest(".fe-block, .sqs-block"))
      .map((b) => ({ b, r: b.getBoundingClientRect(), rule: b.matches(".sqs-block-horizontalrule, .sqs-block-spacer") || !!b.querySelector("hr, .sqs-block-horizontalrule") }))
      .sort((a, b) => a.r.top - b.r.top);
    const groups = [];
    let current = null;
    for (const item of blocks) {
      if (item.rule) { current = null; continue; }
      if (!current || item.r.top > current.bottom + 72) {
        current = { els: [], bottom: 0 };
        groups.push(current);
      }
      current.els.push(item.b);
      current.bottom = Math.max(current.bottom, item.r.bottom);
    }
    return groups.map((g) => g.els).filter((els) => els.length);
  };

  // If the listed sections cover little of the page, fall back to every top-level <section>.
  const pageHeight = document.documentElement.scrollHeight;
  const covered = sectionNodes.reduce((sum, n) => sum + n.getBoundingClientRect().height, 0);
  let nodes = sectionNodes;
  if (covered < pageHeight * 0.5) {
    const all = [...document.querySelectorAll("main section, #sections section, #page section, .Main-content section")]
      .filter((n) => visible(n) && n.getBoundingClientRect().height > 60 && !n.parentElement.closest("section"));
    if (all.reduce((sum, n) => sum + n.getBoundingClientRect().height, 0) > covered) nodes = all;
  }
  const regions = [];
  for (const node of nodes.slice(0, 25)) {
    const h = node.getBoundingClientRect().height;
    const split = h > innerHeight * 1.6 ? bands(node) : [];
    if (split.length > 1) split.forEach((els) => regions.push(els));
    else regions.push([node]);
  }
  const sections = regions.slice(0, 30).map((els, index) => describe(els, index));

  const socialRe = /(instagram|facebook|pinterest|tiktok|twitter|x\.com|youtube|linkedin)\./i;
  const footerLinks = footer ? [...footer.querySelectorAll("a[href]")].filter(visible).map((a) => ({ label: text(a), href: abs(a.getAttribute("href") || "") })) : [];

  return {
    title: document.title,
    colors: {
      background: bgOf(document.querySelector("main") || document.body),
      text: css(bodyText || document.body, "color"),
      heading: css(h1 || h2 || document.body, "color"),
      link: css(link || bodyText || document.body, "color"),
      buttonBackground: button ? bgOf(button) : undefined,
      buttonText: button ? css(button, "color") : undefined,
      headerBackground: header ? bgOf(header) : bgOf(document.body),
      headerText: css(navLink || titleEl || header || document.body, "color"),
      footerBackground: footer ? bgOf(footer) : bgOf(document.body),
      footerText: css(footer ? (footer.querySelector("p, a") || footer) : document.body, "color"),
    },
    fonts: { heading: font(h1 || h2), body: font(bodyText || document.body), nav: navLink ? font(navLink) : undefined, button: button ? font(button) : undefined },
    header: {
      logoUrl: logoImg ? abs(imgSrc(logoImg)) : undefined,
      logoWidthPx: logoImg ? Math.round(logoImg.getBoundingClientRect().width) : undefined,
      siteTitle: titleEl ? text(titleEl) : undefined,
      logoPosition,
      navPosition,
      sticky: header ? /fixed|sticky/.test(css(header, "position")) : false,
      heightPx: Math.round(hr.height),
      announcement: announcementEl ? text(announcementEl) || undefined : undefined,
    },
    footer: {
      text: footer ? text(footer).slice(0, 600) : "",
      links: footerLinks.filter((l) => l.label && !socialRe.test(l.href)).slice(0, 20),
      socialLinks: [...new Set(footerLinks.map((l) => l.href).filter((h) => socialRe.test(h)))],
    },
    sections,
    usesAdobeFonts: !!document.querySelector("link[href*='typekit'], script[src*='typekit'], link[href*='use.typekit']"),
  };
})()`;
