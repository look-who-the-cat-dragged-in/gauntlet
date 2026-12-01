import { BookOpen, CircleCheck, CircleX, ExternalLink, Hourglass } from 'lucide-react';
import { useState } from 'react';
import { mediaUrl } from '../../lib/backend';
import { Button, Input } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import type { QuizView } from './index';
import s from './quiz.module.css';

interface SubmitResult extends ActResult {
  score?: number;
  total?: number;
  passMark?: number;
  results?: Record<string, boolean> | null;
}

export default function QuizPlayer({ view, act, complete }: PlayerStageProps<QuizView>) {
  const [answers, setAnswers] = useState<Record<string, number | string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [waitUntil, setWaitUntil] = useState(0);
  const [, force] = useState(0);
  const set = (id: string, v: number | string) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    if (result?.results) setResult({ ...result, results: { ...result.results, [id]: undefined as unknown as boolean } });
  };
  const answered = view.questions.filter((q) => answers[q.id] !== undefined && answers[q.id] !== '').length;
  const waiting = waitUntil > Date.now();

  const submit = async () => {
    setBusy(true);
    try {
      const r = await act<SubmitResult>('submit', { answers });
      if (r.error === 'rate_limited') {
        const until = Date.now() + (r.retryAfter ?? 30) * 1000;
        setWaitUntil(until);
        window.setTimeout(() => force((n) => n + 1), (r.retryAfter ?? 30) * 1000 + 50);
        return;
      }
      setResult(r);
      if (r.solved) window.setTimeout(complete, 900);
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.root}>
      {view.document?.path && (
        <details className={s.doc}>
          <summary>
            <BookOpen /> <b>{view.document.name || 'The document'}</b>
            <a href={mediaUrl(view.document.path)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              Open <ExternalLink size={13} />
            </a>
          </summary>
          {/* Phones show the PDF best in their own viewer (“Open”); this embed is for big screens. */}
          <iframe src={`${mediaUrl(view.document.path)}#view=FitH`} title={view.document.name || 'Document'} />
        </details>
      )}
      {result && (
        <div className={[s.banner, result.solved ? s.pass : s.fail].filter(Boolean).join(' ')} role="status">
          {result.solved ? <CircleCheck /> : <CircleX />}
          <div>
            <b>
              {result.score} / {result.total}
            </b>{' '}
            {result.solved ? '— that’ll do.' : `— you need ${result.passMark}. ${result.results ? 'The wrong ones are marked.' : 'Which ones are wrong? That’s for you to work out.'}`}
          </div>
        </div>
      )}
      <ol className={s.list}>
        {view.questions.map((q, i) => {
          const mark = result?.results?.[q.id];
          return (
            <li key={q.id} className={[s.q, mark === true && s.right, mark === false && s.wrong].filter(Boolean).join(' ')}>
              <div className={s.qHead}>
                <span className={s.num}>{i + 1}</span>
                <span className={s.prompt}>{q.prompt}</span>
              </div>
              {q.image?.path && <img className={s.img} src={mediaUrl(q.image.path)} alt="" />}
              {q.kind === 'choice' ? (
                <div className={s.options} role="radiogroup" aria-label={q.prompt}>
                  {q.options.map((o, j) =>
                    o.trim() ? (
                      <button key={j} role="radio" aria-checked={answers[q.id] === j} className={[s.opt, answers[q.id] === j && s.picked].filter(Boolean).join(' ')} onClick={() => set(q.id, j)}>
                        <span className={s.letter}>{String.fromCharCode(65 + j)}</span>
                        {o}
                      </button>
                    ) : null,
                  )}
                </div>
              ) : (
                <Input value={String(answers[q.id] ?? '')} onChange={(e) => set(q.id, e.target.value)} placeholder="Your answer" autoComplete="off" spellCheck={false} />
              )}
            </li>
          );
        })}
      </ol>
      <div className={s.submit}>
        <span className={s.count}>
          {waiting ? (
            <>
              <Hourglass /> Hold on — next try in {Math.ceil((waitUntil - Date.now()) / 1000)}s
            </>
          ) : (
            `${answered} of ${view.questions.length} answered · pass mark ${view.passMark}`
          )}
        </span>
        <Button variant="primary" size="lg" loading={busy} disabled={waiting || answered === 0} onClick={submit}>
          Submit answers
        </Button>
      </div>
    </div>
  );
}
