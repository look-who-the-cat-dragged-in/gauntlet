import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, CardSection, ConfirmDialog, Field, IconButton, Input, NumberInput, Row, Segmented, Stack, TextArea } from '../../ui';
import { Callout } from '../shared/EditorKit';
import { newId } from '../shared/play';
import type { EditorProps } from '../types';
import type { OUItem, OUPublic, OUSecret } from './index';
import { hasStaleStarters, upgradeStarterFoods } from './upgrade';
import g from '../shared/games.module.css';

export default function OverUnderEditor({ value, onChange }: EditorProps<OUPublic, OUSecret>) {
  const p = value.public;
  const items = value.secret.items ?? [];
  const [paste, setPaste] = useState('');
  // "Update starter foods": only offered when this stage holds an older copy of the researched list.
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const stale = useMemo(() => hasStaleStarters(items), [items]);
  const preview = useMemo(() => (upgradeOpen ? upgradeStarterFoods(value) : null), [upgradeOpen, value]);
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
          {stale && (
            <Callout tone="warn">
              <Stack gap={8}>
                <span>
                  This stage has an older copy of the researched food list. The new list counts <b>every</b> ingredient on the label (everything in brackets, every “and/or” oil, every
                  color) and shows players the full list after each guess. Updating keeps your own foods, pictures and everyone’s progress.
                </span>
                <div>
                  <Button size="sm" variant="primary" icon={<RefreshCw />} onClick={() => setUpgradeOpen(true)}>
                    Update starter foods…
                  </Button>
                </div>
              </Stack>
            </Callout>
          )}
          <Callout>
            Every starter food was checked against its current US label (December 2026) and counts every ingredient, the way an allergy-parent reads a box. ✓ = checked (hover for where); ·
            = from the usual label. The ± column is each item’s own margin — long labels get a bigger one so a small difference on your box can’t flip an answer.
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
              <span
                title={
                  it.source === 'checked'
                    ? `Matched against a published label${it.ref ? ` — ${it.ref}` : ''}${it.list?.length ? `\n\n${it.list.join(', ')}` : ''}`
                    : it.source === 'label'
                      ? 'From the usual label — glance at the box to be sure'
                      : 'Yours'
                }
                style={{ width: 16 }}
              >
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
      <ConfirmDialog
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        tone="neutral"
        title="Update the starter foods?"
        confirmLabel="Update"
        icon={<RefreshCw />}
        body={
          preview && (
            <Stack gap={8}>
              <span>
                {preview.refreshed} starter food{preview.refreshed === 1 ? '' : 's'} get the fact-checked count and full ingredient list
                {preview.custom ? `; your ${preview.custom} own item${preview.custom === 1 ? ' stays' : 's stay'} exactly as they are` : ''}.
                {preview.bodyUpdated ? ' The counting-rule sentence in the instructions is updated to match.' : ''} Nobody’s progress is touched. Remember to Save afterwards.
              </span>
              {preview.changes.length > 0 && (
                <span style={{ fontSize: 13, color: 'var(--text-3)' }}>
                  {preview.changes.map((c) => `${c.name}: ${c.from} → ${c.to}`).join(' · ')}
                </span>
              )}
            </Stack>
          )
        }
        onConfirm={() => {
          onChange(upgradeStarterFoods(value).config);
          setUpgradeOpen(false);
        }}
      />
    </Stack>
  );
}
