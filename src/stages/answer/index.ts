import { TextCursorInput } from 'lucide-react';
import { lazy } from 'react';
import { DEFAULT_ANSWER, formatDuration, type AnswerSpec } from '../../lib/answers';
import type { MediaItem } from '../shared/media';
import { defineStage } from '../../sdk/define';

export interface AnswerPublic {
  body: string;
  images: MediaItem[];
  placeholder: string;
  submitLabel: string;
}

export interface AnswerSecret {
  answer: AnswerSpec;
  attemptsPerMinute?: number | null;
}

export interface AnswerView {
  images: MediaItem[];
  placeholder: string;
  submitLabel: string;
  inputMode: 'text' | 'decimal' | 'time';
}

const make = (body: string, answer: Partial<AnswerSpec>, placeholder = '') => () => ({
  public: { body, images: [], placeholder, submitLabel: 'Submit' } satisfies AnswerPublic,
  secret: { answer: { ...DEFAULT_ANSWER, ...answer }, attemptsPerMinute: null } satisfies AnswerSecret,
});

export default defineStage<AnswerPublic, AnswerSecret, AnswerView>({
  type: 'answer',
  label: 'Answer',
  description: 'Instructions and optional photos; the player types an answer you define — exact text, one of several, a number range or a time.',
  icon: TextCursorInput,
  hue: 28,
  category: 'words',
  order: 1,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  templates: [
    {
      id: 'photo-hunt',
      label: 'Photo hunt',
      description: 'A set of photos to study. The answer is a word, code or string of letters.',
      title: 'Spot the difference',
      config: make('Study every photo closely.', { mode: 'text', ignoreSpaces: true }, 'Letters'),
    },
    {
      id: 'number',
      label: 'Number lookup',
      description: 'The answer is a number — exact, or anywhere inside a range you set.',
      title: 'Look it up',
      config: make('', { mode: 'number', number: { min: null, max: null } }, 'A number'),
    },
    {
      id: 'time',
      label: 'Time lookup',
      description: 'The answer is a duration like 7:32 — with whatever tolerance you allow.',
      title: 'Against the clock',
      config: make('', { mode: 'time', time: { min: null, max: null } }, 'm:ss'),
    },
    {
      id: 'identify',
      label: 'Identify from photos',
      description: 'Photos plus clues. The answer is an exact code or name.',
      title: 'What is it?',
      config: make('Identify what you see. The answer is its exact code.', { mode: 'text', ignoreSpaces: true }, 'Code'),
    },
    {
      id: 'riddle',
      label: 'Riddle',
      description: 'Plain instructions and a typed answer. The blank canvas.',
      title: 'A riddle',
      config: make('', { mode: 'text', ignoreSpaces: false }),
    },
  ],
  estimate({ public: p }) {
    return { minutes: p.images?.length ? 10 : 6, rough: true, basis: 'rough guess — set your own' };
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p, secret: sec }) {
    const a = sec.answer ?? DEFAULT_ANSWER;
    const photos = p.images?.length ? ` · ${p.images.length} photo${p.images.length === 1 ? '' : 's'}` : '';
    if (a.mode === 'number') {
      const { min, max } = a.number ?? { min: null, max: null };
      if (min == null) return `Number — not set${photos}`;
      return `Number ${max != null && max !== min ? `${min} – ${max}` : min}${photos}`;
    }
    if (a.mode === 'time') {
      const { min, max } = a.time ?? { min: null, max: null };
      if (min == null) return `Time — not set${photos}`;
      return `Time ${formatDuration(min)}${max != null && max !== min ? ` – ${formatDuration(max)}` : ''}${photos}`;
    }
    return `${a.accepted?.length ? `Answer: ${a.accepted.join(' · ')}` : 'No answer set'}${photos}`;
  },
  issues({ secret: sec }) {
    const a = sec.answer;
    if (!a) return ['No answer configured.'];
    if (a.mode === 'number' && a.number?.min == null) return ['Set the number (or range) to accept.'];
    if (a.mode === 'time' && a.time?.min == null) return ['Set the time (or range) to accept.'];
    if (a.mode === 'text' && !a.accepted?.length) return ['Add at least one accepted answer.'];
    return [];
  },
});
