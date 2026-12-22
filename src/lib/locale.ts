/** Codes ISO 3166-1. Les noms sont produits par le navigateur (Intl), dans la bonne langue. */
export const COUNTRY_CODES = (
  "AD AE AF AG AI AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ " +
  "DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GF GH GM GN GP GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP " +
  "KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MQ MR MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NZ " +
  "OM PA PE PF PG PH PK PL PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ " +
  "UA UG US UY UZ VA VC VE VN VU WS XK YE YT ZA ZM ZW"
).split(" ") as [string, ...string[]];

export const LANGUAGES = [
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
  { code: "ar", label: "العربية" },
  { code: "pt", label: "Português" },
  { code: "es", label: "Español" },
  { code: "sw", label: "Kiswahili" },
  { code: "ha", label: "Hausa" },
  { code: "ff", label: "Fulfulde" },
  { code: "bm", label: "Bamanankan" },
  { code: "wo", label: "Wolof" },
  { code: "yo", label: "Yorùbá" },
  { code: "ig", label: "Igbo" },
  { code: "am", label: "አማርኛ" },
  { code: "ln", label: "Lingála" },
  { code: "mg", label: "Malagasy" },
];

const regionNames = new Intl.DisplayNames(["fr"], { type: "region" });
export const countryName = (code: string) => regionNames.of(code) ?? code;
export const countries = () =>
  COUNTRY_CODES.map((code) => ({ code, label: countryName(code) })).sort((a, b) => a.label.localeCompare(b.label, "fr"));

const compact = new Intl.NumberFormat("fr", { notation: "compact", maximumFractionDigits: 1 });
export const formatCount = (n: number) => compact.format(n);

/** « à l'instant », « 5 min », « 3 h », « 2 j », puis la date. */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (seconds < 60) return "à l'instant";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)} j`;
  return new Date(iso).toLocaleDateString("fr", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
