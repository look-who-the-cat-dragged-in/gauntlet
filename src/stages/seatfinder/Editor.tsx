import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button, CardSection, Field, IconButton, Input, NumberInput, Row, Select, Stack } from '../../ui';
import type { EditorProps } from '../types';
import type { Scene, SeatLevel, SeatPublic } from './index';
import g from '../shared/games.module.css';

export default function SeatFinderEditor({ value, onChange }: EditorProps<SeatPublic>) {
  const p = value.public;
  const levels = p.levels ?? [];
  const set = (next: SeatLevel[]) => onChange({ ...value, public: { ...p, levels: next } });
  const setLv = (i: number, patch: Partial<SeatLevel>) => set(levels.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const move = (i: number, d: number) => {
    const next = levels.slice();
    const [l] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + d)), 0, l);
    set(next);
  };
  return (
    <Stack>
      <CardSection title="Party">
        <Field label="Who the seats are for" hint="“Find 4 seats for …”">
          <Input value={p.party} onChange={(e) => onChange({ ...value, public: { ...p, party: e.target.value } })} />
        </Field>
      </CardSection>
      <CardSection title={`Levels (${levels.length})`} actions={<Button size="sm" icon={<Plus />} onClick={() => set([...levels, { name: 'New level', scene: 'subway', seats: 12, need: 3, seconds: 45, chaos: 2, oddSpots: 1 }])}>Add level</Button>}>
        <Stack gap={10}>
          {levels.map((l, i) => (
            <div key={i} className={g.editItem}>
              <div className={g.editRow}>
                <Input value={l.name} onChange={(e) => setLv(i, { name: e.target.value })} />
                <IconButton size="sm" label="Move up" icon={<ArrowUp />} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton size="sm" label="Move down" icon={<ArrowDown />} disabled={i === levels.length - 1} onClick={() => move(i, 1)} />
                <IconButton size="sm" label="Remove level" variant="dangerGhost" icon={<Trash2 />} onClick={() => set(levels.filter((_, j) => j !== i))} />
              </div>
              <Row min={110}>
                <Field label="Place">
                  <Select value={l.scene} onChange={(e) => setLv(i, { scene: e.target.value as Scene })}>
                    <option value="subway">Train car</option>
                    <option value="restaurant">Restaurant</option>
                    <option value="park">Park</option>
                  </Select>
                </Field>
                <Field label="Seats">
                  <NumberInput integer min={2} max={20} value={l.seats} onChange={(v) => setLv(i, { seats: v ?? 10 })} />
                </Field>
                <Field label="Needed">
                  <NumberInput integer min={1} max={12} value={l.need} onChange={(v) => setLv(i, { need: v ?? 2 })} />
                </Field>
                <Field label="Seconds">
                  <NumberInput integer min={10} max={300} value={l.seconds} onChange={(v) => setLv(i, { seconds: v ?? 45 })} />
                </Field>
                <Field label="Chaos (1–5)">
                  <NumberInput integer min={1} max={5} value={l.chaos} onChange={(v) => setLv(i, { chaos: v ?? 2 })} />
                </Field>
                <Field label="Odd spots" hint="Not-really-seats that are always free.">
                  <NumberInput integer min={0} max={3} value={l.oddSpots} onChange={(v) => setLv(i, { oddSpots: v ?? 0 })} />
                </Field>
              </Row>
            </div>
          ))}
        </Stack>
      </CardSection>
    </Stack>
  );
}
