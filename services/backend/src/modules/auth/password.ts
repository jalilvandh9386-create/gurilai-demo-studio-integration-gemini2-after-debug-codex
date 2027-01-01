import crypto from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(crypto.scrypt);
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

export function validateAdminPasswordStrength(password: string): { ok: boolean; error?: string } {
  if (typeof password !== "string" || password.length < 8) {
    return { ok: false, error: "رمز ادمین باید حداقل ۸ کاراکتر باشد." };
  }
  if (password.length > 128) {
    return { ok: false, error: "رمز ادمین نباید بیشتر از ۱۲۸ کاراکتر باشد." };
  }
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    return { ok: false, error: "رمز ادمین باید شامل حداقل یک حرف انگلیسی و یک عدد باشد." };
  }
  return { ok: true };
}

/**
 * Hashes an admin password with scrypt + unique random 16-byte salt.
 * Stored format: scrypt$<saltHex>$<derivedKeyHex>
 */
export async function hashAdminPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SALT_BYTES).toString("hex");
  const derived = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

/**
 * Verifies an admin password in constant time using crypto.timingSafeEqual.
 */
export async function verifyAdminPassword(
  password: string,
  storedHash: string | null | undefined,
): Promise<boolean> {
  if (!password || !storedHash || typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex)) return false;

  try {
    const expected = Buffer.from(expectedHex, "hex");
    const derived = (await scryptAsync(password, salt, expected.length)) as Buffer;
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
