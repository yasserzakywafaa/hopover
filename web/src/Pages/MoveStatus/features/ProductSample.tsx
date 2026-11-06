import { Box, Typography } from "@mui/material";

import { MoveSummary } from "src/shared/types/move";
import { useTranslation } from "react-i18next";

type Sample = NonNullable<MoveSummary["productSample"]>;

const formatPrice = (
  price: { amount: number; currency: string } | undefined,
  locale: string,
) => {
  if (!price) return "";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: price.currency,
    }).format(price.amount);
  } catch {
    return `${price.amount} ${price.currency}`;
  }
};

/** Three products exactly as read from the live site. */
const ProductSample = ({
  products,
  total,
}: {
  products: Sample;
  total?: number;
}) => {
  const { t, i18n } = useTranslation("page");
  return (
    <Box component="section" sx={{ borderBottom: "1px solid var(--line)" }}>
      <Box sx={{ p: "var(--pad)", pb: 3 }}>
        <Typography variant="label" component="p" sx={{ mb: 1.5 }}>
          {t("move.products.label")}
        </Typography>
        <Typography variant="h3" component="h2">
          {t("move.products.title")}
        </Typography>
        {total !== undefined && total > products.length && (
          <Typography variant="body2" sx={{ mt: 1 }}>
            {t("move.products.more", { count: total - products.length })}
          </Typography>
        )}
      </Box>
      <Box
        sx={{
          display: { xs: "flex", sm: "grid" },
          gridTemplateColumns: { sm: "repeat(3, 1fr)" },
          // Phones: one swipeable row with the next card peeking in.
          overflowX: { xs: "auto", sm: "visible" },
          scrollSnapType: { xs: "x mandatory", sm: "none" },
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
        }}
      >
        {products.map((product, index) => (
          <Box
            key={product.url}
            sx={{
              borderTop: "1px solid var(--line)",
              borderLeft: index ? "1px solid var(--line)" : "none",
              p: "var(--pad-cell)",
              flex: { xs: "0 0 72%", sm: "initial" },
              scrollSnapAlign: "start",
            }}
          >
            <Box
              sx={{
                aspectRatio: "1 / 1",
                bgcolor: "#fff",
                border: "1px solid var(--line)",
                overflow: "hidden",
              }}
            >
              {product.imageUrl && (
                <Box
                  component="img"
                  src={`${product.imageUrl}${product.imageUrl.includes("?") ? "&" : "?"}format=500w`}
                  alt={product.title}
                  loading="lazy"
                  sx={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    display: "block",
                  }}
                />
              )}
            </Box>
            <Typography
              variant="body1"
              sx={{ mt: 1.5, color: "text.primary", fontWeight: 500 }}
            >
              {product.title}
            </Typography>
            <Typography variant="body2">
              {formatPrice(product.price, i18n.language)}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export default ProductSample;
