import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { DEFAULT_ANSWER, type AnswerSpec } from '../../lib/answers';
import { Button, CardSection, Field, IconButton, Input, NumberInput, Row, Segmented, Stack, Switch } from '../../ui';
import { AttemptLimitField, ChipsInput, DocumentField, ImageListEditor } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import { blankQuestion, blankTextKey, type QuizKey, type QuizKind, type QuizPublic, type QuizQuestion, type QuizSecret } from './index';
import s from './quiz.module.css';

export default function QuizEditor({ value, onChange }: EditorProps<QuizPublic, QuizSecret>) {
  const p = value.public;
  const sec = value.secret;
  const qs = p.questions ?? [];
  const answers = sec.answers ?? {};
  const save = (questions: QuizQuestion[], nextAnswers: Record<string, QuizKey> = answers) => {
    // Keep only answers for questions that still exist.
    const kept = Object.fromEntries(questions.map((q) => [q.id, nextAnswers[q.id]]).filter(([, k]) => k));
    onChange({ public: { ...p, questions }, secret: { ...sec, answers: kept } });
  };
  const setQ = (i: number, patch: Partial<QuizQuestion>, key?: QuizKey) => {
    const next = qs.map((q, j) => (j === i ? { ...q, ...patch } : q));
    save(next, key ? { ...answers, [qs[i].id]: key } : answers);
  };
  const move = (i: number, d: number) => {
    const next = qs.slice();
    const [q] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + d)), 0, q);
    save(next);
  };
  const add = () => {
    const { q, key } = blankQuestion();
    save([...qs, q], { ...answers, [q.id]: key });
  };
  const passMark = p.passMark == null ? qs.length : Math.min(p.passMark, qs.length);

  return (
    <Stack>
      <CardSection title="Marking">
        <Stack gap={14}>
          <Row>
            <Field label="Pass mark" hint={`Correct answers needed, out of ${qs.length}.`}>
              <NumberInput integer min={1} max={Math.max(1, qs.length)} value={passMark} onChange={(v) => onChange({ ...value, public: { ...p, passMark: v == null || v >= qs.length ? null : v } })} />
            </Field>
            <AttemptLimitField value={sec.attemptsPerMinute} onChange={(attemptsPerMinute) => onChange({ ...value, secret: { ...sec, attemptsPerMinute } })} hint="Submissions per minute for the team. Low keeps guess-and-check slow." />
          </Row>
          <Switch
            checked={p.feedback === 'questions'}
            onCheckedChange={(v) => onChange({ ...value, public: { ...p, feedback: v ? 'questions' : 'score' } })}
            label="Show which answers were wrong"
            hint="Off: they only see their score (“8 / 12”) and have to work out which ones are wrong."
          />
        </Stack>
      </CardSection>

      <CardSection title="Reading material" description="Optional. A PDF they’ll need to answer the questions — say, a rulebook nobody wants to read.">
        <DocumentField value={p.document} onChange={(document) => onChange({ ...value, public: { ...p, document } })} />
      </CardSection>

      <CardSection title={`Questions (${qs.length})`} actions={<Button size="sm" icon={<Plus />} onClick={add}>Add question</Button>}>
        <Stack gap={14}>
          {qs.map((q, i) => (
            <QuestionEditor
              key={q.id}
              index={i}
              count={qs.length}
              q={q}
              answer={answers[q.id]}
              onChange={(patch, key) => setQ(i, patch, key)}
              onMove={(d) => move(i, d)}
              onDelete={() => save(qs.filter((_, j) => j !== i))}
            />
          ))}
          {qs.length === 0 && <p style={{ color: 'var(--text-3)', fontSize: 13 }}>No questions yet.</p>}
        </Stack>
      </CardSection>
    </Stack>
  );
}

function QuestionEditor({
  index,
  count,
  q,
  answer,
  onChange,
  onMove,
  onDelete,
}: {
  index: number;
  count: number;
  q: QuizQuestion;
  answer: QuizKey | undefined;
  onChange: (patch: Partial<QuizQuestion>, key?: QuizKey) => void;
  onMove: (d: number) => void;
  onDelete: () => void;
}) {
  const choice = answer && 'choice' in answer ? answer.choice : 0;
  const text: AnswerSpec = answer && 'text' in answer ? answer.text : { ...DEFAULT_ANSWER, mode: 'text', accepted: [] };
  return (
    <div className={s.q}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span className={s.num}>{index + 1}</span>
        <Input value={q.prompt} onChange={(e) => onChange({ prompt: e.target.value })} placeholder="The question" />
        <IconButton size="sm" label="Move up" icon={<ArrowUp />} disabled={index === 0} onClick={() => onMove(-1)} />
        <IconButton size="sm" label="Move down" icon={<ArrowDown />} disabled={index === count - 1} onClick={() => onMove(1)} />
        <IconButton size="sm" label="Delete question" variant="dangerGhost" icon={<Trash2 />} onClick={onDelete} />
      </div>
      <Segmented<QuizKind>
        value={q.kind}
        onChange={(kind) => onChange({ kind, options: kind === 'choice' && q.options.length < 2 ? ['', '', ''] : q.options }, kind === 'text' ? blankTextKey() : { choice: 0 })}
        options={[
          { value: 'choice', label: 'Multiple choice' },
          { value: 'text', label: 'Typed answer' },
        ]}
      />
      {q.kind === 'choice' ? (
        <Stack gap={8}>
          {q.options.map((o, j) => (
            <div key={j} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="radio" name={`right-${q.id}`} checked={choice === j} onChange={() => onChange({}, { choice: j })} aria-label={`Option ${j + 1} is correct`} />
              <Input value={o} onChange={(e) => onChange({ options: q.options.map((x, k) => (k === j ? e.target.value : x)) })} placeholder={`Option ${String.fromCharCode(65 + j)}`} />
              <IconButton
                size="sm"
                label="Remove option"
                icon={<Trash2 />}
                variant="ghost"
                disabled={q.options.length <= 2}
                onClick={() => onChange({ options: q.options.filter((_, k) => k !== j) }, { choice: choice > j ? choice - 1 : choice === j ? 0 : choice })}
              />
            </div>
          ))}
          <div>
            <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => onChange({ options: [...q.options, ''] })} disabled={q.options.length >= 8}>
              Add option
            </Button>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>The selected circle marks the right answer.</span>
        </Stack>
      ) : (
        <Field label="Accepted answers" hint="Capitals and punctuation are ignored. Press Enter after each.">
          <ChipsInput values={text.accepted ?? []} onChange={(accepted) => onChange({}, { text: { ...text, accepted } })} placeholder="e.g. Mjolnir" />
        </Field>
      )}
      <ImageListEditor images={q.image ? [q.image] : []} onChange={(imgs) => onChange({ image: imgs[imgs.length - 1] ?? null })} max={2} captions={false} />
    </div>
  );
}
