import { useMemo } from 'react';
import { CardSection, Field, Input, NumberInput, Row, Select, Stack } from '../../ui';
import { AttemptLimitField, Callout } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import { blocksOf, numberGrid } from './grid';
import type { CrosswordPublic, CrosswordSecret } from './index';
import s from './crossword.module.css';

/** Type letters straight into the grid; a '#' (or '.') makes a black square. Clues follow the numbering. */
export default function CrosswordEditor({ value, onChange }: EditorProps<CrosswordPublic, CrosswordSecret>) {
  const p = value.public;
  const w = p.width ?? 5;
  const h = p.height ?? 5;
  const rows = Array.from({ length: h }, (_, y) => (value.secret.solution?.[y] ?? '').padEnd(w, ' ').slice(0, w));
  const cells = rows.join('').split('');
  const blocks = useMemo(() => blocksOf(rows, w, h), [rows.join('|'), w, h]); // eslint-disable-line react-hooks/exhaustive-deps
  const { numbers, entries } = useMemo(() => numberGrid(blocks, w, h), [blocks, w, h]);

  const setCells = (next: string[]) => {
    const sol = Array.from({ length: h }, (_, y) => next.slice(y * w, y * w + w).join('').replace(/ /g, '?'));
    onChange({ ...value, secret: { ...value.secret, solution: sol.map((r) => r.replace(/\?/g, ' ')) } });
  };
  const resize = (nw: number, nh: number) => {
    const sol = Array.from({ length: nh }, (_, y) => (value.secret.solution?.[y] ?? '').padEnd(nw, ' ').slice(0, nw));
    onChange({ public: { ...p, width: nw, height: nh }, secret: { ...value.secret, solution: sol } });
  };
  const setClue = (dir: 'across' | 'down', n: number, text: string) => onChange({ ...value, public: { ...p, [dir]: { ...(p[dir] ?? {}), [String(n)]: text } } });

  return (
    <Stack>
      <CardSection title="Grid">
        <Stack gap={14}>
          <Row>
            <Field label="Width">
              <NumberInput integer min={3} max={12} value={w} onChange={(v) => resize(v ?? 5, h)} />
            </Field>
            <Field label="Height">
              <NumberInput integer min={3} max={12} value={h} onChange={(v) => resize(w, v ?? 5)} />
            </Field>
            <Field label="“Check” tells them">
              <Select value={p.feedback} onChange={(e) => onChange({ ...value, public: { ...p, feedback: e.target.value as CrosswordPublic['feedback'] } })}>
                <option value="count">How many squares are wrong</option>
                <option value="cells">Which squares are wrong</option>
                <option value="none">Just right or wrong</option>
              </Select>
            </Field>
            <AttemptLimitField value={value.secret.attemptsPerMinute} onChange={(attemptsPerMinute) => onChange({ ...value, secret: { ...value.secret, attemptsPerMinute } })} />
          </Row>
          <Callout>Type the answer letters. A <code>#</code> or <code>.</code> makes a black square. Numbers appear on their own.</Callout>
          <div className={s.grid} style={{ gridTemplateColumns: `repeat(${w}, 1fr)`, maxWidth: 60 * w }}>
            {cells.map((c, i) => (
              <label key={i} className={[s.cell, blocks[i] && s.blockEdit].filter(Boolean).join(' ')}>
                {numbers[i] != null && <span className={s.n}>{numbers[i]}</span>}
                <input
                  value={c === ' ' ? '' : c}
                  onChange={(e) => {
                    const v = e.target.value.toUpperCase().replace(/\./g, '#').replace(/[^A-Z0-9#]/g, '').slice(-1);
                    setCells(cells.map((x, j) => (j === i ? v || ' ' : x)));
                  }}
                  aria-label={`Square ${i + 1}`}
                />
              </label>
            ))}
          </div>
        </Stack>
      </CardSection>
      <CardSection title="Clues">
        <Row>
          {(['across', 'down'] as const).map((d) => (
            <Stack key={d} gap={8}>
              <b style={{ textTransform: 'capitalize' }}>{d}</b>
              {entries
                .filter((e) => e.dir === d)
                .map((e) => (
                  <Field key={e.num} label={`${e.num} · ${e.cells.map((k) => (cells[k] === ' ' ? '_' : cells[k])).join('')}`}>
                    <Input value={p[d]?.[String(e.num)] ?? ''} onChange={(ev) => setClue(d, e.num, ev.target.value)} />
                  </Field>
                ))}
            </Stack>
          ))}
        </Row>
      </CardSection>
    </Stack>
  );
}
