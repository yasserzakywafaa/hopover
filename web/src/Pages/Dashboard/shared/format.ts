export const money = (cents?: number, currency = "usd") =>
  typeof cents === "number" ? new Intl.NumberFormat(undefined, { style: "currency", currency: currency.toUpperCase() }).format(cents / 100) : "—";

export const when = (value?: string) => (value ? new Date(value).toLocaleString() : "—");

export const phaseOf = (phase?: string) => (phase === "full" ? "full" : "preview");
