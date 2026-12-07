/**
 * Sign-in key helpers — pure functions, no UI, no game content.
 *
 * A "key" is the password a player types on the sign-in screen. The game
 * master can type one, roll a random one, or spell one out of a list of words
 * (an acrostic: the first letter of each word, in order). The acrostic is handy
 * when the key is hidden in physical things — the colours of some objects, the
 * titles on a shelf, labels on jars — because the game master only has to type
 * what's written or seen, in order.
 */

/** Letters and digits that can't be confused with each other (no I/1, O/0). */
export const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** A random key built from crypto-strength randomness. */
export function randomKey(len = 7): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => KEY_ALPHABET[b % KEY_ALPHABET.length]).join('');
}

/** Keys are compared upper-cased with surrounding spaces removed. */
export function normalizeKey(raw: string): string {
  return raw.trim().toUpperCase();
}

/** The first letter of each word, upper-cased. Blank words contribute nothing. */
export function acrosticKey(words: string[]): string {
  return words
    .map((w) => w.trim()[0] ?? '')
    .join('')
    .toUpperCase();
}

/**
 * Words people genuinely disagree on, with what else they might call it.
 * Mostly colours, since "type each thing's colour" is the most common way to
 * hide a key in objects. Add to this freely; it only drives warnings.
 */
export const AMBIGUOUS_WORDS: Readonly<Record<string, readonly string[]>> = {
  teal: ['blue', 'green', 'turquoise'],
  turquoise: ['blue', 'teal', 'green'],
  aqua: ['blue', 'teal'],
  cyan: ['blue', 'teal'],
  navy: ['blue'],
  magenta: ['pink', 'purple'],
  fuchsia: ['pink', 'purple'],
  violet: ['purple'],
  lavender: ['purple'],
  lilac: ['purple'],
  maroon: ['red', 'brown'],
  burgundy: ['red'],
  lime: ['green'],
  mint: ['green'],
  gold: ['yellow', 'orange'],
  tan: ['brown', 'beige'],
  beige: ['tan', 'cream'],
  cream: ['white', 'yellow'],
  peach: ['orange', 'pink'],
  coral: ['orange', 'pink', 'red'],
  silver: ['grey', 'gray'],
  grey: ['gray', 'silver'],
  gray: ['grey', 'silver'],
  rainbow: ['multicolour'],
};

/**
 * Warnings for words a player might name differently, where the other name
 * starts with a different letter (so the key would come out wrong).
 * Example: "Teal" → might be read as blue / green / turquoise → B or G instead of T.
 */
export function acrosticWarnings(words: string[]): string[] {
  const out: string[] = [];
  words.forEach((raw, i) => {
    const w = raw.trim().toLowerCase();
    const alt = AMBIGUOUS_WORDS[w];
    if (!alt) return;
    const own = w[0].toUpperCase();
    const letters = [...new Set(alt.map((a) => a[0].toUpperCase()))].filter((l) => l !== own);
    if (letters.length) out.push(`#${i + 1} (${raw.trim()}) might be read as ${alt.join(' / ')} → ${letters.join(' or ')} instead of ${own}.`);
  });
  return out;
}
