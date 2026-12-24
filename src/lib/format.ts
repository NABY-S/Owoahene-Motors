/** Ghanaian local number (0XXXXXXXXX) to international digits (233XXXXXXXXX). */
export function toInternationalGh(local: string) {
  const digits = local.replace(/\D/g, "");
  if (!/^0\d{9}$/.test(digits)) throw new Error(`Invalid Ghana phone number: ${local}`);
  return `233${digits.slice(1)}`;
}

export function whatsappLink(local: string, message: string) {
  return `https://wa.me/${toInternationalGh(local)}?text=${encodeURIComponent(message)}`;
}

export function money(amount: number | null, currency: string) {
  if (amount === null) return "No price";
  const figure = new Intl.NumberFormat("en-GH", { maximumFractionDigits: 2 }).format(amount);
  return `${currency === "USD" ? "US$" : "GH₵"} ${figure}`;
}
