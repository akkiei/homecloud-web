/** No 0/O, 1/I/L: codes are typed by hand on the laptop. */
export const PAIR_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const PAIR_CODE_LENGTH = 8;

/** Accepts a code as typed: any case, with spaces or dashes. */
export function normalizePairCode(raw: string): string | null {
  const code = raw.replace(/[\s-]/g, "").toUpperCase();
  if (code.length !== PAIR_CODE_LENGTH) return null;
  for (const ch of code) if (!PAIR_CODE_ALPHABET.includes(ch)) return null;
  return code;
}
