/** Unicode NFKC, locale-independent lower casing and collapsed whitespace. */
export function normalize(value: unknown): string {
  return typeof value === "string" ? value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase() : "";
}
