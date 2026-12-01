import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, CardSection, Field, IconButton, Input, NumberInput, Row, Segmented, Stack, TextArea } from '../../ui';
import { Callout } from '../shared/EditorKit';
import { newId } from '../shared/play';
import type { EditorProps } from '../types';
import type { OUItem, OUPublic, OUSecret } from './index';
import g from '../shared/games.module.css';

export default function OverUnderEditor({ value, onChange }: EditorProps<OUPublic, OUSecret>) {
  const p = value.public;
  const items = value.secret.items ?? [];
  const [paste, setPaste] = useState('');
  const setItems = (next: OUItem[]) => onChange({ ...value, secret: { ...value.secret, items: next } });
  const setItem = (id: string, patch: Partial<OUItem>) => setItems(items.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  // "Name, 12" or "Name — 12 — a note" per line.
  const addPasted = () => {
    const rows = paste
      .split('\n')
      .map((l) => l.split(/\s*[,\t—|]\s*/))
      .filter((c) => c[0]?.trim() && Number.isFinite(Number(c[1])));
    setItems([...items, ...rows.map((c) => ({ id: newId('f'), name: c[0].trim(), count: Number(c[1]), note: (c[2] ?? '').trim() }))]);
    setPaste('');
  };
  return (
    <Stack>
      <CardSection title="Game">
        <Stack gap={14}>
          <Segmented<OUPublic['mode']>
            value={p.mode}
            onChange={(mode) => onChange({ ...value, public: { ...p, mode } })}
            options={[
              { value: 'line', label: 'Over / under a line' },
              { value: 'versus', label: 'Which has more?' },
            ]}
          />
          <Row>
            <Field label="Streak to win">
              <NumberInput integer min={1} max={50} value={p.streak} onChange={(v) => onChange({ ...value, public: { ...p, streak: v ?? 10 } })} />
            </Field>
            <Field label="What’s being counted" hint="“ingredients”, “calories”…">
              <Input value={p.unit} onChange={(e) => onChange({ ...value, public: { ...p, unit: e.target.value } })} />
            </Field>
            <Field label="Safety margin" hint="Lines (and head-to-head pairs) are always at least this far from the real number, so a ±1 counting difference can’t flip an answer.">
              <NumberInput min={1} max={50} value={value.secret.margin} onChange={(v) => onChange({ ...value, secret: { ...value.secret, margin: v ?? 2 } })} />
            </Field>
          </Row>
        </Stack>
      </CardSection>
      <CardSection title={`The list (${items.length})`} description="Numbers stay on the server until a guess is in. The note is shown after each guess.">
        <Stack gap={10}>
          <Callout>
            Ingredient counts change when recipes change, and stores carry different versions. ✓ = matched against a published label; · = from the usual label (glance at the box to be sure). The
            ± column is each item’s own margin — long labels get a bigger one so a small difference can’t flip an answer.
          </Callout>
          {items.map((it) => (
            <div key={it.id} className={g.editRow}>
              <Input value={it.name} onChange={(e) => setItem(it.id, { name: e.target.value })} />
              <div style={{ width: 90 }}>
                <NumberInput min={0} value={it.count} onChange={(v) => setItem(it.id, { count: v ?? 0 })} />
              </div>
              <Input value={it.note} onChange={(e) => setItem(it.id, { note: e.target.value })} placeholder="Note" />
              <div style={{ width: 80 }} title="This item’s own margin (for long or changeable labels)">
                <NumberInput min={0} max={50} value={it.margin ?? null} onChange={(v) => setItem(it.id, { margin: v ?? undefined })} placeholder="±" />
              </div>
              <span title={it.source === 'checked' ? 'Matched against a published label' : it.source === 'label' ? 'From the usual label — glance at the box to be sure' : 'Yours'} style={{ width: 16 }}>
                {it.source === 'checked' ? '✓' : it.source === 'label' ? '·' : ''}
              </span>
              <IconButton size="sm" label="Remove" variant="dangerGhost" icon={<Trash2 />} onClick={() => setItems(items.filter((x) => x.id !== it.id))} />
            </div>
          ))}
          <Button size="sm" icon={<Plus />} onClick={() => setItems([...items, { id: newId('f'), name: '', count: 0, note: '' }])}>
            Add one
          </Button>
          <Field label="Paste a list" hint="One per line: “Name, number” or “Name, number, note”.">
            <TextArea rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Fig bars, 14\nPretzels, 6, the twisty kind'} />
          </Field>
          <div>
            <Button size="sm" onClick={addPasted} disabled={!paste.trim()}>
              Add pasted lines
            </Button>
          </div>
        </Stack>
      </CardSection>
    </Stack>
  );
}
