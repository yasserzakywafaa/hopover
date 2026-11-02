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
  // 7.1 paints section colours on a .section-background layer, not the section itself.
  const sectionBg = (node) => {
    const layer = node.querySelector && node.querySelector(":scope > .section-background, :scope > .section-border > .section-background, :scope .section-background");
    if (layer && layer.closest("section, .page-section") === (node.closest ? node.closest("section, .page-section") : null)) {
      const c = css(layer, "backgroundColor");
      if (!isTransparent(c)) return c;
    }
    const sec = node.closest && node.closest("section.page-section");
    if (sec && sec !== node) {
      const l2 = sec.querySelector(".section-background");
      if (l2 && !isTransparent(css(l2, "backgroundColor"))) return css(l2, "backgroundColor");
    }
    return bgOf(node);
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
  // Squarespace keeps the original in data-image/data-src; currentSrc is often a 300w thumbnail.
  const imgSrc = (img) => img.getAttribute("data-image") || img.getAttribute("data-src") || img.currentSrc || img.src || "";
  const hiRes = (u, w) => {
    if (!u) return u;
    try {
      const url = new URL(u, location.href);
      if (/squarespace-cdn\.com|sqspcdn\.com/.test(url.hostname)) { url.search = ""; url.searchParams.set("format", w + "w"); }
      return url.toString();
    } catch (e) { return u; }
  };
  // Blocks that are third-party widgets (calendars, booking, embeds, maps, forms): their text is not page copy.
  const WIDGETS = [
    [".sqs-block-calendar, .calendar-block", "calendar"],
    [".sqs-block-acuity, .sqs-block-scheduling, iframe[src*='acuityscheduling'], iframe[src*='squarespacescheduling']", "scheduling"],
    [".sqs-block-code, .sqs-block-embed, .embed-block", "embed"],
    [".sqs-block-map, .map-block", "map"],
    [".sqs-block-form, .form-block", "form"],
    [".sqs-block-tock, .sqs-block-opentable, .sqs-block-donation, .sqs-block-menu, .sqs-block-soundcloud, .sqs-block-audio, .sqs-block-instagram, .sqs-block-socialaccountlinks-v2", "widget"],
    [".summary-item-record-type-event, .eventlist, .sqs-block-summary-v2[data-block-json*='events']", "events"],
  ];
  const WIDGET_SEL = WIDGETS.map((w) => w[0]).join(", ");
  const inWidget = (el) => !!(el.closest && el.closest(WIDGET_SEL)) && !(el.closest && el.closest(".newsletter-block, .sqs-block-newsletter"));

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
  // Nav position from the visible nav links themselves (templates keep hidden mobile/duplicate navs around).
  const navLinks = header ? [...header.querySelectorAll("nav a, .header-nav-item a, [class*=Nav] a, #mainNavigation a")]
    .filter((a) => visible(a) && !((c) => c && header.contains(c))(a.closest(".Cart, .header-actions, [class*=cart], [class*=Cart]")) && !(brand && (brand === a || brand.contains(a) || a.contains(brand)))) : [];
  const navRects = navLinks.map((a) => a.getBoundingClientRect()).filter((r) => r.top < hr.bottom + 4);
  const navEl = navRects.length ? true : null;
  let navPosition = "hidden";
  if (navEl && br) {
    const nr = { top: Math.min(...navRects.map((r) => r.top)), left: Math.min(...navRects.map((r) => r.left)), right: Math.max(...navRects.map((r) => r.right)) };
    nr.width = nr.right - nr.left;
    if (nr.top > br.bottom - 4) navPosition = "below";
    else if (Math.abs(centre(nr) - (hr.left + hr.width / 2)) < hr.width * 0.12) navPosition = "center";
    else navPosition = "right";
  }
  // Only the announcement bar's own text (7.1's .header-announcement-bar-wrapper is the whole header).
  const announcementEl = first([".sqs-announcement-bar-text-inner", ".sqs-announcement-bar-text", "#announcement-bar-text-inner-id"]);

  // Sections
  const sectionNodes = (() => {
    const lists = [
      "#sections > section",
      "#sections > .page-section",
      "section.page-section",
      ".Index-page",
      ".Main-content > .sqs-layout",
      "main .sqs-layout",
      "article .sqs-layout",
      "main > section",
      "main > div > section",
    ];
    for (const s of lists) {
      const nodes = [...document.querySelectorAll(s)].filter((n) => visible(n) && n.getBoundingClientRect().height > 60 && !(n.parentElement && n.parentElement.closest(".sqs-layout")));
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
    // 7.0 parallax (Brine, Pacific…): the image is moved to .Parallax-host, linked by data-parallax-id.
    if (!backgroundImage) {
      const pid = (node.getAttribute && node.getAttribute("data-parallax-id")) || ((node.querySelector && node.querySelector("[data-parallax-id]")) || { getAttribute: () => null }).getAttribute("data-parallax-id");
      const pImg = pid && document.querySelector('.Parallax-item[data-parallax-id="' + pid + '"] img, [data-parallax-item][data-parallax-id="' + pid + '"] img');
      const pItem = pImg && pImg.closest("[data-parallax-item]");
      // Templates keep parallax items for every page; only a visible one is this section's background.
      if (pImg && pItem && visible(pItem) && pItem.getBoundingClientRect().height > 100) backgroundImage = abs(imgSrc(pImg));
    }
    const imgs = all("img").filter((img) => visible(img) && !inWidget(img));
    const widgets = [...new Set(WIDGETS.filter(([sel]) => all(sel).some((el) => visible(el) && !el.closest(".newsletter-block, .sqs-block-newsletter"))).map(([, kind]) => kind))];
    if (!backgroundImage) {
      const cover = all(".section-background img, .section-background-content img, .Index-page-image img, .banner-thumbnail-wrapper img")[0];
      const onScreen = (img) => { const ir = img.getBoundingClientRect(); return ir.left >= -10 && ir.right <= innerWidth + 10; };
      const big = (cover && onScreen(cover) ? cover : null) || imgs.find((img) => {
        const ir = img.getBoundingClientRect();
        return ir.width > r.width * 0.9 && ir.height > r.height * 0.7 && onScreen(img);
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
    const hasBackgroundMedia = (!!bgMedia && bgMedia.getBoundingClientRect().height > r.height * 0.6) || (!!backgroundImage && node.matches && node.matches(".Intro, .Index-page--has-image, [data-parallax-original-element]"));
    if (backgroundImage) backgroundImage = hiRes(backgroundImage, 2500);
    const contentImgs = imgs
      .map((img) => ({ img, ir: img.getBoundingClientRect() }))
      // Off-screen slides of a carousel are not on the page as seen.
      .filter(({ img, ir }) => ir.width > 60 && ir.height > 60 && abs(imgSrc(img)) !== backgroundImage && ir.left >= -10 && ir.right <= innerWidth + 10);
    const images = contentImgs.slice(0, 12).map(({ img, ir }) => ({
      url: hiRes(abs(imgSrc(img)), ir.width > r.width * 0.6 ? 2500 : 1500),
      alt: img.alt || undefined,
      widthRatio: Math.round((ir.width / Math.max(1, r.width)) * 100) / 100,
      leftRatio: Math.round(((ir.left + ir.width / 2 - r.left) / Math.max(1, r.width)) * 100) / 100,
    }));
    const firstTop = contentImgs.length ? Math.min(...contentImgs.map(({ ir }) => ir.top)) : 0;
    const columns = contentImgs.length ? Math.max(1, contentImgs.filter(({ ir }) => ir.top - firstTop < 80).length) : 1;
    const headingEls = all("h1, h2, h3").filter((el) => visible(el) && !inWidget(el) && text(el));
    // Marquees repeat one phrase ("Sale • Sale • Sale •"): keep it once.
    const unrepeat = (t) => { const m = t.match(/^(.{3,80}?)(?:[^\p{L}\p{N}]{0,6}\1)+[^\p{L}\p{N}]*$/u); return m ? m[1].replace(/[^\p{L}\p{N}]+$/u, "").trim() : t; };
    const rawHeadings = headingEls.map(text).map(unrepeat);
    // A title split over two heading lines ("The" / "Falling Star") reads as one.
    const headings = (rawHeadings.length > 1 && rawHeadings[0].split(/\s+/).length === 1 && rawHeadings[0].length <= 4 ? [rawHeadings[0] + " " + rawHeadings[1], ...rawHeadings.slice(2)] : rawHeadings).slice(0, 8);
    const headingLevels = headingEls.slice(0, 8).map((el) => Number(el.tagName[1]));
    const headingSizePx = headingEls[0] ? Math.round(parseFloat(css(headingEls[0], "fontSize"))) : undefined;
    const paragraphs = all("p, h4, h5, h6").filter((el) => visible(el) && !inWidget(el)).map(text).filter((t) => t.length > 2 && !/powered by squarespace|^squarespace$|made with squarespace/i.test(t)).filter((t, i, list) => list.indexOf(t) === i).slice(0, 8);
    const BUTTON_SEL = "a.sqs-block-button-element, a.sqs-button-element--primary, a.sqs-button-element--secondary, a.sqs-button-element--tertiary, a.btn, .sqs-block-button a, a[class*=button]";
    const buttons = all(BUTTON_SEL)
      .filter((el) => visible(el) && !inWidget(el)).map((a) => ({ label: text(a), href: abs(a.getAttribute("href") || "") })).filter((b) => b.label).slice(0, 4);
    // Columns (classic layout .col / Fluid Engine blocks side by side): image + its own heading, text and button.
    // Columns by geometry (works for 7.0 rows, 7.1 Fluid Engine and stacked rows):
    // each image owns the heading/text/button below it whose centre falls inside its width.
    const colImgs = contentImgs.filter(({ ir }) => ir.width < r.width * 0.45);
    const sameRow = colImgs.length >= 2 && Math.max(...colImgs.map(({ ir }) => ir.top)) - Math.min(...colImgs.map(({ ir }) => ir.top)) < 80;
    const owned = (el, ir) => { const er = el.getBoundingClientRect(); const cx = er.left + er.width / 2; return cx >= ir.left && cx <= ir.right && er.top >= ir.top + ir.height * 0.5; };
    const columnItems = sameRow ? colImgs.slice(0, 6).map(({ img, ir }) => {
      const h = all("h1, h2, h3, h4").find((el) => visible(el) && !inWidget(el) && text(el) && owned(el, ir));
      const ps = all("p").filter((el) => visible(el) && !inWidget(el) && text(el).length > 2 && owned(el, ir)).map(text);
      const b = all(BUTTON_SEL).find((el) => visible(el) && text(el) && owned(el, ir));
      return { image: hiRes(abs(imgSrc(img)), 1500), heading: h ? text(h) : undefined, text: ps.join(" ") || undefined, button: b ? { label: text(b), href: abs(b.getAttribute("href") || "") } : undefined };
    }) : undefined;
    // Same-site product links only (instagram.com/p/… is a post, not a product).
    const productLinks = new Set(all("a[href]").map((a) => abs(a.getAttribute("href") || "")).filter((h) => { try { const u = new URL(h); return u.host === location.host && /\/p\/[^/]+/.test(u.pathname); } catch (e) { return false; } })).size
      + all(".ProductList-item, .product-list-item, .summary-item .summary-price, .sqs-block-product, .product-block").length;
    const firstText = all("h1, h2, h3, p")[0];
    return {
      index,
      top: Math.round(r.top + scrollY),
      height: Math.round(r.height),
      background: sectionBg(node),
      backgroundImage,
      hasBackgroundMedia,
      headings,
      paragraphs,
      buttons,
      images,
      headingLevels,
      headingSizePx,
      columnItems,
      widgets,
      hasEmailForm: all("input[type=email], .newsletter-form, .newsletter-block, .sqs-block-newsletter").filter((el) => !el.closest(".sqs-block-form")).length > 0,
      hasAccordion: all(".accordion-item, .accordion-items-container > li, details").filter(visible).length >= 2,
      productLinks,
      productUrls: [...new Set(all("a[href]").filter((a) => visible(a) && !inWidget(a) && a.querySelector("img, .summary-thumbnail, [class*=image]")).map((a) => abs(a.getAttribute("href") || "")).filter((h) => h && new URL(h).host === location.host && new URL(h).pathname.split("/").filter(Boolean).length >= 2))].slice(0, 12),
      productCount: all(".summary-item, .ProductList-item, .product-list-item, .grid-item, .sqs-block-product").filter((el) => visible(el) && el.querySelector("img")).length || undefined,
      hasVideo: all("video, .sqs-video-wrapper, iframe[src*=youtube], iframe[src*=vimeo], .video-block").length > 0,
      textAlign: firstText ? css(firstText, "textAlign") : "left",
      textBackground: (() => { const t = all("h1, h2, h3, p").find((el) => visible(el) && !inWidget(el) && text(el)); return t ? bgOf(t) : undefined; })(),
      textFirst: !!(firstText && contentImgs[0] && firstText.getBoundingClientRect().top < contentImgs[0].ir.top - 10),
      overlap: all(".design-layout-collage, .design-layout-poster, .layout-caption-overlay").length > 0,
      textColor: (() => { const t = all("h1, h2, h3, p").find((el) => visible(el) && !inWidget(el) && text(el)); return t ? css(t, "color") : undefined; })(),
      columns,
      kind: "rich_text",
    };
  };

  // Fluid Engine (7.1) and long 7.0 pages often put everything in one section:
  // split tall sections into bands of blocks separated by gaps or rules.
  const bands = (node) => {
    // Horizontal rules are the author's own section breaks: split on them first.
    const hasRules = [...node.querySelectorAll(".sqs-block-horizontalrule")].some(visible);
    const rows = [...node.querySelectorAll(".sqs-layout > .row")]
      .filter((row) => visible(row) && row.getBoundingClientRect().height > 60 && !row.parentElement.closest(".row"));
    if (rows.length > 1 && !hasRules) return rows.map((row) => [row]);
    const blocks = [...node.querySelectorAll(".fe-block, .sqs-block")]
      .filter((b) => visible(b) && !b.parentElement.closest(".fe-block, .sqs-block"))
      .map((b) => ({ b, r: b.getBoundingClientRect(), rule: b.matches(".sqs-block-horizontalrule, .sqs-block-spacer") || !!b.querySelector("hr, .sqs-block-horizontalrule") }))
      .sort((a, b) => a.r.top - b.r.top);
    const groups = [];
    let current = null;
    for (const item of blocks) {
      if (item.rule) { current = null; continue; }
      if (!current || (!hasRules && item.r.top > current.bottom + 72)) {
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
  // 7.0 templates put the hero (Intro / banner) outside <main>.
  const firstTop = nodes.length ? Math.min(...nodes.map((n) => n.getBoundingClientRect().top)) : Infinity;
  const heroes = [...document.querySelectorAll("section.Intro, .Intro--has-image, #bannerWrapper, #banner-area-wrapper, #banner-area, .Index-page--has-image:first-child, .banner-thumbnail-wrapper")]
    .filter((h) => visible(h) && h.getBoundingClientRect().height > 150 && h.getBoundingClientRect().top < firstTop && !nodes.some((n) => n.contains(h) || h.contains(n)))
    .filter((h, i, list) => !list.some((o) => o !== h && o.contains(h)));
  if (heroes.length) nodes = heroes.slice(0, 1).concat(nodes);
  const regions = [];
  for (const node of nodes.slice(0, 25)) {
    const h = node.getBoundingClientRect().height;
    const split = h > innerHeight * 1.6 || (node.matches(".sqs-layout") && !node.matches(".Intro-content")) ? bands(node) : [];
    if (split.length > 1) split.forEach((els) => regions.push(els));
    else regions.push([node]);
  }
  const sections = regions.slice(0, 30).map((els, index) => describe(els, index));

  const socialRe = /(instagram|facebook|pinterest|tiktok|twitter|x\.com|youtube|linkedin)\./i;
  const footerLinks = footer ? [...footer.querySelectorAll("a[href]")].filter(visible).map((a) => ({ label: text(a), href: abs(a.getAttribute("href") || "") })) : [];

  return {
    title: document.title,
    colors: {
      // The colour most of the page is painted in (by section height), else <main>'s.
      background: (() => {
        const weight = {};
        sections.forEach((sec) => { weight[sec.background] = (weight[sec.background] || 0) + sec.height; });
        const top = Object.entries(weight).sort((a, b) => b[1] - a[1])[0];
        return top ? top[0] : bgOf(document.querySelector("main") || document.body);
      })(),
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
    fonts: { heading: font(h1 || h2), body: font(bodyText || document.body), nav: navLink ? font(navLink) : undefined, button: button ? font(button) : undefined,
      sizes: { h1: h1 ? parseFloat(css(h1, "fontSize")) : undefined, h2: (first(["main h2", "h2"]) && parseFloat(css(first(["main h2", "h2"]), "fontSize"))) || undefined, h3: (first(["main h3", "h3"]) && parseFloat(css(first(["main h3", "h3"]), "fontSize"))) || undefined, body: bodyText ? parseFloat(css(bodyText, "fontSize")) : undefined } },
    buttonStyle: button ? { radiusPx: parseFloat(css(button, "borderTopLeftRadius")) || 0, borderPx: parseFloat(css(button, "borderTopWidth")) || 0, paddingY: parseFloat(css(button, "paddingTop")) || undefined, paddingX: parseFloat(css(button, "paddingLeft")) || undefined, sizePx: parseFloat(css(button, "fontSize")) || undefined } : undefined,
    announcementColors: announcementEl ? { background: bgOf(announcementEl), text: css(announcementEl.querySelector("p, a, span") || announcementEl, "color") } : undefined,
    contentWidthPx: (() => { const el = first([".Main-content .sqs-layout", "main .sqs-layout", ".content-wrapper", "main .content", "main"]); return el ? Math.round(el.getBoundingClientRect().width) : undefined; })(),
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
