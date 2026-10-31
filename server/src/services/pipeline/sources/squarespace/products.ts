import * as html from "./html";

import { Money, ProductKind, SnapshotProduct, SnapshotVariant } from "../../snapshot";

const KIND: Record<number, ProductKind> = { 1: "physical", 2: "digital", 3: "service", 4: "gift_card" };

const money = (value: any, fallbackCurrency = "USD"): Money | undefined => {
  if (!value) return undefined;
  if (typeof value === "object" && "value" in value) {
    return { amount: Number(value.value), currency: value.currency ?? fallbackCurrency };
  }
  return undefined;
};

const centsMoney = (cents: number | undefined, currency: string): Money | undefined =>
  typeof cents === "number" ? { amount: cents / 100, currency } : undefined;

export const handleFromUrl = (url: string): string => {
  const parts = new URL(url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(parts[parts.length - 1] ?? "item").toLowerCase();
};

/** Maps a Squarespace product item (collection or product `?format=json`) to the snapshot. */
export const productFromJsonItem = (item: Record<string, any>, origin: string): SnapshotProduct => {
  const currency = item.priceMoney?.currency ?? item.variants?.[0]?.priceMoney?.currency ?? "USD";
  const optionNames: string[] =
    item.variantOptionOrdering ??
    [...new Set((item.variants ?? []).flatMap((v: any) => Object.keys(v.attributes ?? {})))];

  const imageById = new Map<string, string>();
  const images = (item.items ?? [])
    .filter((img: any) => img.assetUrl)
    .map((img: any) => {
      const url = html.originalImageUrl(img.assetUrl);
      if (img.id) imageById.set(img.id, url);
      return { url, alt: html.realAlt(img.altText ?? img.title ?? img.description) };
    });
  if (!images.length && item.assetUrl) images.push({ url: html.originalImageUrl(item.assetUrl), alt: undefined });

  const variants: SnapshotVariant[] = (item.variants ?? []).map((v: any) => {
    const price = money(v.priceMoney, currency) ?? centsMoney(v.price, currency) ?? { amount: 0, currency };
    const salePrice = v.onSale ? money(v.salePriceMoney, currency) ?? centsMoney(v.salePrice, currency) : undefined;
    const unlimited = Boolean(v.unlimited);
    const stock = typeof v.qtyInStock === "number" ? v.qtyInStock : undefined;
    return {
      sku: v.sku || undefined,
      options: v.attributes ?? {},
      price,
      salePrice,
      onSale: Boolean(v.onSale),
      soldOut: !unlimited && stock === 0,
      stock,
      unlimitedStock: unlimited,
      weightKg: typeof v.weight === "number" && v.weight > 0 ? v.weight : undefined,
      imageUrls: (v.imageIds ?? []).map((id: string) => imageById.get(id)).filter(Boolean),
    };
  });

  if (!variants.length) {
    const price = money(item.priceMoney, currency) ?? centsMoney(item.priceCents, currency) ?? { amount: 0, currency };
    variants.push({ options: {}, price, onSale: Boolean(item.onSale), soldOut: false, imageUrls: [] });
  }

  const sourceUrl = new URL(item.fullUrl ?? "/", origin).toString();
  return {
    sourceId: String(item.id ?? sourceUrl),
    sourceUrl,
    handle: item.urlId ? String(item.urlId).toLowerCase() : handleFromUrl(sourceUrl),
    title: html.text(item.title) || "Untitled product",
    descriptionHtml: item.body ?? item.excerpt ?? "",
    kind: KIND[item.productType as number] ?? "physical",
    images,
    variants,
    optionNames,
    categories: item.categories ?? [],
    tags: item.tags ?? [],
    reviews: [],
    seo: {
      title: item.seoData?.seoTitle || undefined,
      description: item.seoData?.seoDescription || item.excerpt?.replace(/<[^>]+>/g, "").trim() || undefined,
    },
  };
};

const POUND_IN_KG = 0.45359237;

/** Variant from SQUARESPACE_CONTEXT.product.variants. */
const variantFromContext = (v: Record<string, any>, fallbackCurrency: string): SnapshotVariant => {
  const toMoney = (m: any): Money | undefined =>
    m && m.decimalValue !== undefined ? { amount: Number(m.decimalValue), currency: m.currencyCode ?? fallbackCurrency } : undefined;
  const unlimited = Boolean(v.stock?.unlimited);
  const stock = typeof v.stock?.quantity === "number" ? v.stock.quantity : undefined;
  const weight = Number(v.shippingWeight?.value ?? 0);
  const unit = String(v.shippingWeight?.unit ?? "KILOGRAM").toUpperCase();
  return {
    sku: v.sku || undefined,
    options: v.attributes ?? {},
    price: toMoney(v.price) ?? { amount: 0, currency: fallbackCurrency },
    salePrice: v.onSale ? toMoney(v.salePrice) : undefined,
    onSale: Boolean(v.onSale),
    soldOut: !unlimited && stock === 0,
    stock,
    unlimitedStock: unlimited,
    weightKg: weight > 0 ? Math.round((unit.startsWith("POUND") ? weight * POUND_IN_KG : unit.startsWith("GRAM") ? weight / 1000 : unit.startsWith("OUNCE") ? weight * 0.0283495 : weight) * 1000) / 1000 : undefined,
    imageUrls: [],
  };
};

/**
 * Product from its public page: JSON-LD Product (title, price, currency,
 * availability, SKU), the gallery (images + alt), `data-variants` (options,
 * SKUs, prices, stock, weight) and the description block. This path must be
 * able to do the whole job alone (brief §2b), and on Squarespace's default
 * robots.txt it is the only path.
 */
export const productFromHtml = (pageHtml: string, url: string): SnapshotProduct | null => {
  const $ = html.load(pageHtml);
  const ld = html.jsonLdProduct($);
  const context = html.squarespaceContext(pageHtml);
  // Only real product pages: blog posts and pages have neither.
  if (!ld && !context?.product) return null;
  const siteSuffix = /\s+[—|-]\s+[^—|-]+$/;
  const title =
    html.text($(".ProductItem-details-title, .product-title").first().text()) ||
    html.text(ld?.name).replace(siteSuffix, "") ||
    html.text($("h1").first().text());
  if (!title) return null;

  const offers = ([] as any[]).concat(ld?.offers?.offers ?? ld?.offers ?? []);
  const currency = offers[0]?.priceCurrency ?? "USD";
  if (offers[0] && offers[0].price === undefined && offers[0].lowPrice !== undefined) offers[0].price = offers[0].lowPrice;

  let images = html.productGalleryImages($, url);
  if (!images.length) {
    images = ([] as any[])
      .concat(ld?.image ?? [])
      .map((img) => (typeof img === "string" ? img : img?.url))
      .filter(Boolean)
      .map((src: string) => ({ url: html.originalImageUrl(src), alt: undefined }));
  }

  const contextVariants: Record<string, any>[] = context?.product?.variants ?? [];
  const variantData = contextVariants.length ? [] : html.productVariantsData($);
  const optionNames: string[] =
    context?.product?.variantAttributeNames ??
    [...new Set([...contextVariants, ...variantData].flatMap((v) => Object.keys(v.attributes ?? {})))];
  const variants: SnapshotVariant[] = contextVariants.length
    ? contextVariants.map((v) => variantFromContext(v, currency))
    : variantData.length
    ? variantData.map((v) => {
        const price = money(v.priceMoney, currency) ?? centsMoney(v.price, currency) ?? { amount: Number(offers[0]?.price ?? 0), currency };
        const unlimited = Boolean(v.unlimited);
        const stock = typeof v.qtyInStock === "number" ? v.qtyInStock : undefined;
        return {
          sku: v.sku || undefined,
          options: v.attributes ?? {},
          price,
          salePrice: v.onSale ? money(v.salePriceMoney, currency) ?? centsMoney(v.salePrice, currency) : undefined,
          onSale: Boolean(v.onSale),
          soldOut: !unlimited && stock === 0,
          stock,
          unlimitedStock: unlimited,
          weightKg: typeof v.weight === "number" && v.weight > 0 ? v.weight : undefined,
          imageUrls: [],
        };
      })
    : (offers.length ? offers : [{}]).map((offer: any) => ({
        sku: offer.sku || undefined,
        options: {},
        price: { amount: Number(offer.price ?? 0), currency },
        onSale: false,
        soldOut: /OutOfStock|SoldOut/i.test(offer.availability ?? ""),
        imageUrls: [],
      }));

  const descriptionHtml =
    $(".ProductItem-details-excerpt, .product-description, .ProductItem-additional").first().html()?.trim() ||
    (ld?.description ? `<p>${html.text(ld.description)}</p>` : "");

  const productId =
    $("[data-product-id]").first().attr("data-product-id") ?? $("[data-item-id]").first().attr("data-item-id") ?? url;

  return {
    sourceId: productId,
    sourceUrl: url,
    handle: handleFromUrl(url),
    title,
    descriptionHtml,
    kind: KIND[context?.product?.productType as number] ?? ($(".product-digital, [data-digital-product]").length ? "digital" : "physical"),
    images,
    variants,
    optionNames,
    categories: [],
    tags: [],
    reviews: html.reviews($),
    seo: html.pageSeo($),
  };
};
