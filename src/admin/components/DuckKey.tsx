import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, Dialog, IconButton, Input, Stack } from '../../ui';
import { Callout } from '../../stages/shared/EditorKit';

/**
 * Duck key builder. Number some ducks underneath, put them in order, take the
 * first letter of each one's colour: that's the key. Type the colours here in
 * number order and it spells the key out — and flags colours people might
 * name differently (is that teal, or green, or blue?).
 */

/** Colours whose name people genuinely disagree on, with what else they might call it. */
const AMBIGUOUS: Record<string, string[]> = {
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

export interface DuckRow {
  colour: string;
}

export function duckKey(rows: DuckRow[]): string {
  return rows
    .map((r) => r.colour.trim()[0] ?? '')
    .join('')
    .toUpperCase();
}

export function duckWarnings(rows: DuckRow[]): string[] {
  const out: string[] = [];
  rows.forEach((r, i) => {
    const c = r.colour.trim().toLowerCase();
    const alt = AMBIGUOUS[c];
    if (alt) {
      const letters = [...new Set(alt.map((a) => a[0].toUpperCase()))].filter((l) => l !== c[0].toUpperCase());
      if (letters.length) out.push(`Duck ${i + 1} (${r.colour}) might be read as ${alt.join(' / ')} → ${letters.join(' or ')} instead of ${c[0].toUpperCase()}.`);
    }
  });
  return out;
}

export function DuckKeyDialog({ open, onOpenChange, onUse }: { open: boolean; onOpenChange: (o: boolean) => void; onUse: (key: string) => void }) {
  const [rows, setRows] = useState<DuckRow[]>(() => Array.from({ length: 10 }, () => ({ colour: '' })));
  const key = duckKey(rows);
  const warnings = useMemo(() => duckWarnings(rows), [rows]);
  const filled = rows.filter((r) => r.colour.trim()).length;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Build a key from the ducks"
      description="Write a number under some ducks. In number order, type each duck’s colour — the first letters spell the key. Put random letters under the rest so the numbered ones don’t stand out."
      width={520}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant="primary"
            disabled={key.length < 3 || filled !== rows.length}
            onClick={() => {
              onUse(key);
              onOpenChange(false);
            }}
          >
            Use {key || 'key'}
          </Button>
        </>
      }
    >
      <Stack gap={10}>
        {rows.map((r, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 34px 32px', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-3)' }}>Duck #{i + 1}</span>
            <Input value={r.colour} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { colour: e.target.value } : x)))} placeholder={['Purple', 'Green', 'Red', 'Yellow'][i % 4]} />
            <b style={{ fontFamily: 'var(--font-mono)', textAlign: 'center' }}>{r.colour.trim()[0]?.toUpperCase() ?? '·'}</b>
            <IconButton size="sm" label="Remove duck" icon={<Trash2 />} variant="ghost" disabled={rows.length <= 3} onClick={() => setRows(rows.filter((_, j) => j !== i))} />
          </div>
        ))}
        <div>
          <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => setRows([...rows, { colour: '' }])} disabled={rows.length >= 24}>
            Another duck
          </Button>
        </div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 22, letterSpacing: '0.12em', padding: '6px 0' }}>{key || '—'}</div>
        {warnings.map((w) => (
          <Callout key={w} tone="warn">
            {w} Use a clearer duck, or ask for a key that works either way.
          </Callout>
        ))}
        <Callout>
          Splitting the key across both boxes? Number 1–5 in one pack and 6–10 in the other, give both players this same key, and neither can get in
          without the other’s ducks. (Each person still gets their own username.)
        </Callout>
      </Stack>
    </Dialog>
  );
}
