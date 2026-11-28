import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react';
import type { CSSProperties } from 'react';
import { mediaUrl } from '../../lib/backend';
import { Button, CardSection, Field, IconButton, Input, NumberInput, Row, Segmented, Stack, Switch } from '../../ui';
import { AttemptLimitField, Callout, ImageListEditor } from '../shared/EditorKit';
import type { MediaItem } from '../shared/media';
import type { EditorProps } from '../types';
import { blankRound, tileCount, type CaptchaMode, type CaptchaPublic, type CaptchaRound, type CaptchaSecret } from './index';
import s from './captcha.module.css';

export default function CaptchaEditor({ value, onChange }: EditorProps<CaptchaPublic, CaptchaSecret>) {
  const p = value.public;
  const sec = value.secret;
  const rounds = p.rounds ?? [];
  const answers = rounds.map((_, i) => sec.answers?.[i] ?? []);

  /** Rounds and their answers live in two arrays (public vs secret); keep them in step. */
  const save = (nextRounds: CaptchaRound[], nextAnswers: number[][]) =>
    onChange({ public: { ...p, rounds: nextRounds }, secret: { ...sec, answers: nextAnswers } });

  const setRound = (i: number, patch: Partial<CaptchaRound>, ans?: number[]) =>
    save(
      rounds.map((r, j) => (j === i ? { ...r, ...patch } : r)),
      answers.map((a, j) => (j === i ? (ans ?? a) : a)),
    );
  const move = (i: number, d: number) => {
    const r = rounds.slice();
    const a = answers.slice();
    const j = Math.max(0, Math.min(r.length - 1, i + d));
    [r[i], r[j]] = [r[j], r[i]];
    [a[i], a[j]] = [a[j], a[i]];
    save(r, a);
  };

  return (
    <Stack>
      <CardSection title="Behaviour">
        <Stack gap={14}>
          <Row>
            <Field label="Checkbox text">
              <Input value={p.checkboxLabel} onChange={(e) => onChange({ ...value, public: { ...p, checkboxLabel: e.target.value } })} placeholder="I’m not a robot" />
            </Field>
            <AttemptLimitField value={sec.attemptsPerMinute} onChange={(attemptsPerMinute) => onChange({ ...value, secret: { ...sec, attemptsPerMinute } })} hint="Verifies per minute for the team. Keeps tile-mashing slow." />
          </Row>
          <Switch
            checked={p.resetOnMiss}
            onCheckedChange={(resetOnMiss) => onChange({ ...value, public: { ...p, resetOnMiss } })}
            label="A wrong answer sends them back to round 1"
            hint="Peak annoyance. Use with care."
          />
        </Stack>
      </CardSection>

      {rounds.map((r, i) => (
        <CardSection
          key={i}
          title={`Round ${i + 1}`}
          actions={
            <div style={{ display: 'flex', gap: 4 }}>
              <IconButton size="sm" label="Move earlier" icon={<ArrowUp />} disabled={i === 0} onClick={() => move(i, -1)} />
              <IconButton size="sm" label="Move later" icon={<ArrowDown />} disabled={i === rounds.length - 1} onClick={() => move(i, 1)} />
              <IconButton size="sm" label="Delete round" variant="dangerGhost" icon={<Trash2 />} onClick={() => save(rounds.filter((_, j) => j !== i), answers.filter((_, j) => j !== i))} />
            </div>
          }
        >
          <RoundEditor round={r} answer={answers[i]} onChange={(patch, ans) => setRound(i, patch, ans)} />
        </CardSection>
      ))}

      <div>
        <Button icon={<Plus />} onClick={() => save([...rounds, blankRound()], [...answers, []])}>
          Add round
        </Button>
      </div>
    </Stack>
  );
}

function RoundEditor({ round, answer, onChange }: { round: CaptchaRound; answer: number[]; onChange: (patch: Partial<CaptchaRound>, ans?: number[]) => void }) {
  const picked = new Set(answer);
  const toggle = (i: number) => {
    const n = new Set(picked);
    if (n.has(i)) n.delete(i);
    else n.add(i);
    onChange({}, [...n].sort((a, b) => a - b));
  };
  // When photos are added, removed or reordered, carry the ticks along by photo.
  const setImages = (images: MediaItem[]) => {
    const right = new Set(answer.map((i) => round.images[i]?.path).filter(Boolean));
    onChange({ images }, images.map((img, i) => (right.has(img.path) ? i : -1)).filter((i) => i >= 0));
  };
  const tiles = tileCount(round);

  return (
    <Stack>
      <Field label="Prompt">
        <Input value={round.prompt} onChange={(e) => onChange({ prompt: e.target.value })} placeholder="Select all images with ducks" />
      </Field>
      <Segmented<CaptchaMode>
        value={round.mode}
        onChange={(mode) => onChange({ mode }, [])}
        options={[
          { value: 'photos', label: 'Grid of photos' },
          { value: 'tiles', label: 'One photo, cut into tiles' },
        ]}
      />
      {round.mode === 'photos' ? (
        <ImageListEditor images={round.images} onChange={setImages} max={16} captions={false} />
      ) : (
        <>
          <ImageListEditor images={round.image ? [round.image] : []} onChange={(imgs) => onChange({ image: imgs[imgs.length - 1] ?? null }, [])} max={2} captions={false} />
          <Row>
            <Field label="Rows">
              <NumberInput integer min={1} max={8} value={round.rows} onChange={(rows) => onChange({ rows: rows ?? 4 }, [])} />
            </Field>
            <Field label="Columns">
              <NumberInput integer min={1} max={8} value={round.cols} onChange={(cols) => onChange({ cols: cols ?? 4 }, [])} />
            </Field>
          </Row>
        </>
      )}
      {tiles > 0 && (round.mode === 'photos' || round.image) && (
        <Field label="Which are correct?" hint="Tick every one that matches. Ticking none is allowed — then the right move is “Skip”.">
          <TilePicker round={round} picked={picked} onToggle={toggle} />
        </Field>
      )}
      {round.mode === 'photos' && round.images.length > 0 && round.images.length < 4 && <Callout tone="warn">Real ones use 9 or 16. Add a few more photos.</Callout>}
    </Stack>
  );
}

function TilePicker({ round, picked, onToggle }: { round: CaptchaRound; picked: Set<number>; onToggle: (i: number) => void }) {
  const tiles = tileCount(round);
  const cols = round.mode === 'tiles' ? round.cols : tiles <= 4 ? 2 : tiles <= 9 ? 3 : 4;
  const rows = round.mode === 'tiles' ? round.rows : Math.ceil(tiles / cols);
  return (
    <div className={s.grid} style={{ '--cols': cols, maxWidth: 360, padding: 0 } as CSSProperties}>
      {Array.from({ length: tiles }, (_, i) => {
        const img = round.mode === 'photos' ? round.images[i] : null;
        const r = Math.floor(i / cols);
        const c = i % cols;
        const on = picked.has(i);
        return (
          <button key={i} type="button" className={[s.tile, on && s.on].filter(Boolean).join(' ')} onClick={() => onToggle(i)} aria-pressed={on}>
            {img ? (
              <img src={mediaUrl(img.thumb ?? img.path)} alt="" />
            ) : (
              <span
                className={s.slice}
                style={{
                  backgroundImage: round.image ? `url(${mediaUrl(round.image.path)})` : undefined,
                  backgroundSize: `${cols * 100}% ${rows * 100}%`,
                  backgroundPosition: `${cols > 1 ? (c / (cols - 1)) * 100 : 0}% ${rows > 1 ? (r / (rows - 1)) * 100 : 0}%`,
                }}
              />
            )}
            {on && (
              <span className={s.tick}>
                <Check />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
