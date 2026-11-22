/**
 * Answer matching, mirrored exactly from `game.normalize_answer` /
 * `game.check_answer` in db/core/10_helpers.sql. The server is the only
 * authority — this copy powers the control panel's "Test an answer" box.
 */
export type AnswerMode = 'text' | 'number' | 'time';

export interface AnswerSpec {
  mode: AnswerMode;
  accepted: string[];
  caseSensitive?: boolean;
  ignoreSpaces?: boolean;
  ignorePunctuation?: boolean;
  number?: { min: number | null; max: number | null };
  time?: { min: number | null; max: number | null };
}

export const DEFAULT_ANSWER: AnswerSpec = {
  mode: 'text',
  accepted: [],
  caseSensitive: false,
  ignoreSpaces: true,
  ignorePunctuation: true,
  number: { min: null, max: null },
  time: { min: null, max: null },
};

const CURLY = /[‘’‚‛]/g;
const CURLY_DOUBLE = /[“”„‟]/g;
const ASCII_PUNCT = /[!-\/:-@[-`{-~]/g;
const SPACES = /[ \t\r\n\f\v]+/g;

export function normalizeAnswer(value: string, spec: Partial<AnswerSpec>): string {
  let v = (value ?? '').normalize('NFKC').replace(CURLY, "'").replace(CURLY_DOUBLE, '"');
  if (!spec.caseSensitive) v = v.toLowerCase();
  if (spec.ignorePunctuation ?? true) v = v.replace(ASCII_PUNCT, '');
  if (spec.ignoreSpaces ?? false) v = v.replace(SPACES, '');
  else v = v.replace(SPACES, ' ').trim();
  return v;
}

export function parseNumber(input: string): number | null {
  const m = (input ?? '').replace(/,/g, '').replace(/ /g, '').match(/-?[0-9]*\.?[0-9]+/);
  return m ? Number(m[0]) : null;
}

export function parseDuration(input: string): number | null {
  const v = (input ?? '').trim();
  if (/^[0-9]+(\.[0-9]+)?$/.test(v)) return Number(v);
  if (!/^[0-9]+(:[0-5]?[0-9]){1,2}(\.[0-9]+)?$/.test(v)) return null;
  return v.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds)) return '';
  const whole = Math.floor(totalSeconds);
  const frac = totalSeconds - whole;
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const ss = String(s).padStart(2, '0') + (frac > 0 ? frac.toFixed(2).slice(1).replace(/0+$/, '') : '');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function checkAnswer(spec: AnswerSpec | null | undefined, input: string): boolean {
  if (!spec) return false;
  if (spec.mode === 'number' || spec.mode === 'time') {
    const n = spec.mode === 'number' ? parseNumber(input) : parseDuration(input);
    if (n == null) return false;
    const range = spec.mode === 'number' ? spec.number : spec.time;
    const lo = range?.min;
    if (lo == null) return false;
    const hi = range?.max ?? lo;
    return n >= Math.min(lo, hi) && n <= Math.max(lo, hi);
  }
  const norm = normalizeAnswer(input, spec);
  if (!norm) return false;
  return (spec.accepted ?? []).some((a) => normalizeAnswer(a, spec) === norm);
}
