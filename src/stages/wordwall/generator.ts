import { pm } from '../../lib/prng';
import { WORDS } from './words';

/** Deterministic nonsense prose: same seed, same wall. */
export function generateText(count: number, seed: number, punctuation = true): string {
  let s = Math.max(1, Math.floor(seed) % 2147483646) || 1;
  const next = (n: number) => {
    s = pm(s);
    return s % n;
  };
  const out: string[] = [];
  let sentence = 0;
  let sentenceLen = 6 + next(14);
  for (let i = 0; i < count; i++) {
    let w = WORDS[next(WORDS.length)];
    if (punctuation && sentence === 0) w = w[0].toUpperCase() + w.slice(1);
    sentence++;
    const last = i === count - 1;
    if (punctuation && (sentence >= sentenceLen || last)) {
      w += next(9) === 0 ? '?' : '.';
      sentence = 0;
      sentenceLen = 6 + next(14);
    } else if (punctuation && sentence > 2 && next(12) === 0) {
      w += ',';
    }
    out.push(w);
  }
  return out.join(' ');
}

export function splitWords(text: string): string[] {
  const t = (text ?? '').trim();
  return t ? t.split(/[ \t\r\n\f\v]+/) : [];
}
