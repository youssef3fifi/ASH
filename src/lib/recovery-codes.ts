import { createHash, randomInt } from "node:crypto";

/** Crockford base32 without I, L, O and U, so codes survive being read aloud or written down. */
const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const recoveryCodeCount = 8;

/** 16 characters from 32 symbols: 80 bits per code, so a fast hash is enough. */
export function generateRecoveryCode() {
  const characters = Array.from(
    { length: 16 },
    () => alphabet[randomInt(alphabet.length)],
  ).join("");
  return characters.match(/.{4}/g)!.join("-");
}

export function normalizeRecoveryCode(code: string) {
  return code
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
}

export function isRecoveryCodeShape(code: string) {
  return /^[0-9A-HJKMNP-TV-Z]{16}$/.test(normalizeRecoveryCode(code));
}

export function hashRecoveryCode(code: string) {
  return createHash("sha256").update(normalizeRecoveryCode(code)).digest("hex");
}

export function issueRecoveryCodes(count = recoveryCodeCount) {
  const codes = Array.from({ length: count }, generateRecoveryCode);
  return { codes, hashes: codes.map(hashRecoveryCode) };
}
