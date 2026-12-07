import { ListChecks } from 'lucide-react';
import { lazy } from 'react';
import { DEFAULT_ANSWER, type AnswerSpec } from '../../lib/answers';
import type { DocumentRef } from '../shared/EditorKit';
import type { MediaItem } from '../shared/media';
import { defineStage } from '../../sdk/define';
import { marvelQuiz } from './marvel';

/**
 * Trivia quiz — multiple-choice and typed questions, marked together on the
 * server. Hit the pass mark to solve it. By default they only learn their
 * score, so finding the wrong ones is part of the fun.
 */
export type QuizKind = 'choice' | 'text';

export interface QuizQuestion {
  id: string;
  prompt: string;
  kind: QuizKind;
  options: string[];
  image: MediaItem | null;
}

export interface QuizPublic {
  body: string;
  questions: QuizQuestion[];
  /** Correct answers needed; null = all of them. */
  passMark: number | null;
  feedback: 'score' | 'questions';
  /** v3: a document to read for the answers (e.g. a board game's rulebook). */
  document?: DocumentRef | null;
}

export type QuizKey = { choice: number } | { text: AnswerSpec };

export interface QuizSecret {
  answers: Record<string, QuizKey>;
  attemptsPerMinute?: number | null;
}

export interface QuizView {
  body: string;
  questions: QuizQuestion[];
  passMark: number;
  feedback: 'score' | 'questions';
  document: DocumentRef | null;
  best: number;
  tries: number;
}

export const newQuestionId = () => `q${Math.random().toString(36).slice(2, 8)}`;

export const blankQuestion = (): { q: QuizQuestion; key: QuizKey } => ({
  q: { id: newQuestionId(), prompt: '', kind: 'choice', options: ['', '', ''], image: null },
  key: { choice: 0 },
});

export const blankTextKey = (): QuizKey => ({ text: { ...DEFAULT_ANSWER, mode: 'text', accepted: [] } });

export default defineStage<QuizPublic, QuizSecret, QuizView>({
  type: 'quiz',
  label: 'Trivia quiz',
  description: 'A round of questions — multiple choice or typed — marked together on the server. Hit the pass mark to get through.',
  icon: ListChecks,
  hue: 0,
  category: 'words',
  order: 2,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  templates: [
    {
      id: 'rulebook',
      label: 'Read the rulebook',
      description: 'Upload a PDF (a board game’s rules, a manual…) and ask questions only it can answer.',
      title: 'Read the rules',
      config: () => {
        const { q, key } = blankQuestion();
        return {
          public: {
            body: 'Everything you need is in the rulebook. **All of it.** Every single page. Good luck.',
            questions: [{ ...q, prompt: 'A question the rulebook answers' }],
            passMark: null,
            feedback: 'score',
            document: null,
          },
          secret: { answers: { [q.id]: key }, attemptsPerMinute: 2 },
        };
      },
    },
    { id: 'marvel', label: 'Marvel trivia', description: 'Twelve MCU questions to start from. Edit them to taste.', title: 'Assemble', config: marvelQuiz },
    {
      id: 'blank',
      label: 'Blank quiz',
      description: 'Write your own questions.',
      title: 'Pop quiz',
      config: () => {
        const { q, key } = blankQuestion();
        return { public: { body: '', questions: [q], passMark: null, feedback: 'score' }, secret: { answers: { [q.id]: key }, attemptsPerMinute: 3 } };
      },
    },
  ],
  describeLive(live: { best?: number; tries?: number }) {
    return [
      { label: 'Best', value: String(live.best ?? 0) },
      { label: 'Tries', value: String(live.tries ?? 0) },
    ];
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    const n = p.questions?.length ?? 0;
    const pass = p.passMark == null ? n : Math.min(n, p.passMark);
    return `${n} question${n === 1 ? '' : 's'} · pass ${pass}/${n} · ${p.feedback === 'questions' ? 'marks each' : 'score only'}`;
  },
  issues({ public: p, secret: s }) {
    if (!p.questions?.length) return ['Add at least one question.'];
    const problems: string[] = [];
    p.questions.forEach((q, i) => {
      const key = s.answers?.[q.id];
      if (!q.prompt.trim()) problems.push(`Question ${i + 1} has no text.`);
      if (q.kind === 'choice' && (q.options.filter((o) => o.trim()).length < 2 || !key || !('choice' in key) || !q.options[key.choice]?.trim()))
        problems.push(`Question ${i + 1} needs options and a right answer.`);
      if (q.kind === 'text' && (!key || !('text' in key) || !key.text.accepted?.length)) problems.push(`Question ${i + 1} needs an accepted answer.`);
    });
    return problems.slice(0, 3);
  },
  estimate({ public: p }) {
    const n = p.questions?.length ?? 1;
    const all = p.passMark == null || p.passMark >= n;
    const once = 0.6 * n;
    // With score-only feedback and no room for error, expect a few rounds of hunting for the wrong one.
    const retries = p.feedback === 'score' ? (all ? 1.2 : 0.6) : 0.3;
    return { minutes: once * (1 + retries), high: once * (1 + retries * 2.5), basis: `${n} questions, ${p.feedback === 'score' ? 'score only' : 'each marked'}` };
  },
});
