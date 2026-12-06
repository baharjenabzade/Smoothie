export function money(n: number, currency: string, locale: string) {
  // Toman isn't an ISO currency, so Intl can't format it: group the digits and add the word
  if (currency === "IRT") return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(n)} ${locale.startsWith("fa") ? "تومان" : "Toman"}`;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  } catch {
    return `${n} ${currency}`;
  }
}
