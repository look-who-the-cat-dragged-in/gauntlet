import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { mediaUrl } from '../../lib/backend';
import { Button, CardSection, Field, IconButton, Input, Row, Segmented, Stack, TextArea } from '../../ui';
import { Avatar } from '../avatar/Avatar';
import { AvatarBuilder } from '../avatar/AvatarBuilder';
import { randomLook } from '../avatar/look';
import type { ConfigEditorProps } from '../types';
import type { IslandConfig, Resident } from './types';
import { defaultIslandConfig } from './defaults';
import s from './editor.module.css';

/**
 * Control panel: the island itself — its name, the sky, and the residents.
 * Which resident asks for which challenge is set on each stage ("Placement").
 */
export default function IslandEditor({ value, onChange }: ConfigEditorProps<IslandConfig>) {
  const c: IslandConfig = { ...defaultIslandConfig(), ...value, residents: value.residents ?? defaultIslandConfig().residents };
  const set = (patch: Partial<IslandConfig>) => onChange({ ...c, ...patch });
  const [open, setOpen] = useState<string | null>(null);
  const setResident = (id: string, patch: Partial<Resident>) => set({ residents: c.residents.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const move = (i: number, d: number) => {
    const next = c.residents.slice();
    const [r] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + d)), 0, r);
    set({ residents: next });
  };
  const add = () => {
    const id = `r${Math.random().toString(36).slice(2, 8)}`;
    set({ residents: [...c.residents, { id, name: 'New resident', look: randomLook(Math.floor(Math.random() * 1e9)), chatter: '' }] });
    setOpen(id);
  };

  return (
    <Stack>
      <CardSection title="The island">
        <Stack gap={14}>
          <Row>
            <Field label="Island name">
              <Input value={c.islandName} onChange={(e) => set({ islandName: e.target.value })} placeholder="Happy Island" />
            </Field>
            <Field label="Meter label" hint="The hearts at the top fill as challenges are solved.">
              <Input value={c.meterLabel} onChange={(e) => set({ meterLabel: e.target.value })} placeholder="Island happiness" />
            </Field>
          </Row>
          <Field label="Sky">
            <Segmented<IslandConfig['sky']>
              value={c.sky}
              onChange={(sky) => set({ sky })}
              options={[
                { value: 'day', label: 'Day' },
                { value: 'sunset', label: 'Sunset' },
                { value: 'night', label: 'Night' },
              ]}
            />
          </Field>
          <Field label="Notice board title" hint="Challenges that no resident asks for are pinned here.">
            <Input value={c.noticeBoardTitle} onChange={(e) => set({ noticeBoardTitle: e.target.value })} />
          </Field>
          <Field label="Small talk" hint="One line each. A resident with nothing to ask says one of these (unless they have their own line).">
            <TextArea rows={4} value={(c.chatter ?? []).join('\n')} onChange={(e) => set({ chatter: e.target.value.split('\n') })} />
          </Field>
        </Stack>
      </CardSection>

      <CardSection
        title={`Residents (${c.residents.length})`}
        description="Everyone who lives on the island. Build each one from parts, or give them a photo face. Then, on each stage, pick who asks for it."
        actions={
          <Button size="sm" icon={<Plus />} onClick={add}>
            Add resident
          </Button>
        }
      >
        <div className={s.residents}>
          {c.residents.map((r, i) => (
            <div key={r.id} className={s.resident}>
              <div className={s.residentRow}>
                <button className={s.expand} onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                  {open === r.id ? <ChevronDown /> : <ChevronRight />}
                  <Avatar look={r.look} photo={r.photo?.path ? mediaUrl(r.photo.path) : null} size={40} bust />
                </button>
                <Input value={r.name} onChange={(e) => setResident(r.id, { name: e.target.value })} aria-label="Name" />
                <IconButton size="sm" label="Move up" icon={<ArrowUp />} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton size="sm" label="Move down" icon={<ArrowDown />} disabled={i === c.residents.length - 1} onClick={() => move(i, 1)} />
                <IconButton size="sm" label="Remove resident" variant="dangerGhost" icon={<Trash2 />} onClick={() => set({ residents: c.residents.filter((x) => x.id !== r.id) })} />
              </div>
              {open === r.id && (
                <div className={s.residentBody}>
                  <AvatarBuilder value={r.look} onChange={(look) => setResident(r.id, { look })} photo={r.photo ?? null} onPhoto={(photo) => setResident(r.id, { photo })} />
                  <Field label="Their own small talk" hint="Optional. What they say when they have nothing to ask.">
                    <Input value={r.chatter ?? ''} onChange={(e) => setResident(r.id, { chatter: e.target.value })} placeholder="I once ate a whole pineapple. Sideways." />
                  </Field>
                  <div className={s.idNote}>
                    Resident id <code>{r.id}</code>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </CardSection>
    </Stack>
  );
}
