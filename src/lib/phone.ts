import parsePhoneNumber, { type CountryCode } from "libphonenumber-js";

/** « 70 12 34 56 » au Burkina, ou « +33 6 … » : renvoie +22670123456, ou null si le numéro est impossible. À utiliser côté serveur (fichier lourd). */
export function toInternational(input: string, country: string | null): string | null {
  const number = parsePhoneNumber(input.trim().replace(/^00/, "+"), (country ?? "BF") as CountryCode);
  return number?.isValid() ? number.number : null;
}

export const readablePhone = (phone: string) => parsePhoneNumber(phone)?.formatInternational() ?? phone;
