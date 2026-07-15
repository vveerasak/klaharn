import type { Country } from "./types";

/** 18 destinations — code, Thai name, English search aliases, flag, default
 *  currency, decorative icon, and pale icon-tile tint. Verbatim from prototype. */
export const COUNTRIES: Country[] = [
  { code: "JP", name: "ญี่ปุ่น", en: "japan", flag: "🇯🇵", cur: "JPY", icon: "🗼", bg: "#e7eff0" },
  { code: "KR", name: "เกาหลีใต้", en: "south korea", flag: "🇰🇷", cur: "KRW", icon: "🏯", bg: "#f3eef0" },
  { code: "US", name: "สหรัฐอเมริกา", en: "usa united states america", flag: "🇺🇸", cur: "USD", icon: "🗽", bg: "#eef1f6" },
  { code: "GB", name: "สหราชอาณาจักร", en: "uk united kingdom britain england", flag: "🇬🇧", cur: "GBP", icon: "🎡", bg: "#eef0f4" },
  { code: "FR", name: "ฝรั่งเศส", en: "france", flag: "🇫🇷", cur: "EUR", icon: "🗼", bg: "#eef0e9" },
  { code: "IT", name: "อิตาลี", en: "italy", flag: "🇮🇹", cur: "EUR", icon: "🍕", bg: "#f1efe7" },
  { code: "DE", name: "เยอรมนี", en: "germany", flag: "🇩🇪", cur: "EUR", icon: "🍺", bg: "#f0ede6" },
  { code: "ES", name: "สเปน", en: "spain", flag: "🇪🇸", cur: "EUR", icon: "💃", bg: "#f6efe9" },
  { code: "CH", name: "สวิตเซอร์แลนด์", en: "switzerland", flag: "🇨🇭", cur: "CHF", icon: "🏔️", bg: "#eef1f2" },
  { code: "SG", name: "สิงคโปร์", en: "singapore", flag: "🇸🇬", cur: "SGD", icon: "🦁", bg: "#f6efe9" },
  { code: "MY", name: "มาเลเซีย", en: "malaysia", flag: "🇲🇾", cur: "MYR", icon: "🏙️", bg: "#eef1ee" },
  { code: "VN", name: "เวียดนาม", en: "vietnam", flag: "🇻🇳", cur: "VND", icon: "🛵", bg: "#f2eee8" },
  { code: "CN", name: "จีน", en: "china", flag: "🇨🇳", cur: "CNY", icon: "🐼", bg: "#f3eeea" },
  { code: "HK", name: "ฮ่องกง", en: "hong kong", flag: "🇭🇰", cur: "HKD", icon: "🌆", bg: "#eef0f2" },
  { code: "TW", name: "ไต้หวัน", en: "taiwan", flag: "🇹🇼", cur: "TWD", icon: "🧋", bg: "#f1eee8" },
  { code: "AU", name: "ออสเตรเลีย", en: "australia", flag: "🇦🇺", cur: "AUD", icon: "🦘", bg: "#f2efe8" },
  { code: "ID", name: "อินโดนีเซีย", en: "indonesia bali", flag: "🇮🇩", cur: "IDR", icon: "🏝️", bg: "#eef1ee" },
  { code: "TH", name: "ไทย", en: "thailand", flag: "🇹🇭", cur: "THB", icon: "🛺", bg: "#eef1e6" },
];

export function findCountry(code: string): Country | undefined {
  return COUNTRIES.find((c) => c.code === code);
}

/** Round-robin avatar palette (owner is always green `#4c6138`). */
export const MEMBER_COLORS = [
  "#c26b4f",
  "#4f6d8c",
  "#7d5c8c",
  "#a5713f",
  "#6d8c4f",
  "#8c6d4f",
  "#4c6138",
];

/**
 * Filter countries by Thai name or English alias, optionally pinning the
 * user's home country to the top (Trip Create / Profile behavior).
 */
export function filterCountries(query: string, homeCode?: string): Country[] {
  const q = query.trim().toLowerCase();
  const matched = q
    ? COUNTRIES.filter(
        (c) => c.name.toLowerCase().includes(q) || c.en.includes(q),
      )
    : COUNTRIES.slice();
  if (!homeCode) return matched;
  const home = matched.filter((c) => c.code === homeCode);
  const rest = matched.filter((c) => c.code !== homeCode);
  return [...home, ...rest];
}
