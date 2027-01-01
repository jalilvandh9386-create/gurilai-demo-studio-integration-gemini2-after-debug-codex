/**
 * Converts Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII 0-9.
 */
export function toAsciiDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

/**
 * Validates and normalizes Iranian mobile numbers to canonical 09XXXXXXXXX (11 digits).
 * Accepts optional +98 / 0098 / 98 prefix or 10 digits starting with 9.
 * Rejects malformed lengths, non-09 numbers, and obviously dummy repeated sequences.
 */
export function normalizeValidIranPhone(rawInput: string): string | null {
  const cleaned = toAsciiDigits(rawInput).replace(/[\s\-().]/g, "");
  let normalized = cleaned;

  if (normalized.startsWith("+98")) {
    normalized = `0${normalized.slice(3)}`;
  } else if (normalized.startsWith("0098")) {
    normalized = `0${normalized.slice(4)}`;
  } else if (normalized.startsWith("98") && normalized.length === 12) {
    normalized = `0${normalized.slice(2)}`;
  } else if (normalized.startsWith("9") && normalized.length === 10) {
    normalized = `0${normalized}`;
  }

  if (!/^09\d{9}$/.test(normalized)) {
    return null;
  }

  // Reject identical trailing digits (e.g. 09000000000, 09999999999)
  const suffix = normalized.slice(2);
  if (/^(\d)\1{8}$/.test(suffix)) {
    return null;
  }

  return normalized;
}
