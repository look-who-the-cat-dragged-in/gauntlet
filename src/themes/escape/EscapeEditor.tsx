import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button, CardSection, Field, IconButton, Input, Row, Select, Stack } from '../../ui';
import type { ConfigEditorProps } from '../types';
import type { EscapeConfig, Floor, RoomStyle } from './types';
import { defaultEscapeConfig } from './index';
import { ROOM_STYLES } from './objects';
import { Room } from './Room';
import s from './escape.module.css';

/**
 * Control panel: the building. Floors line up with sections — the stages
 * above the first checkpoint are the ground floor, each checkpoint starts the
 * next floor up. Add as many floors here as you have sections.
 */
export default function EscapeEditor({ value, onChange }: ConfigEditorProps<EscapeConfig>) {
  const c: EscapeConfig = { ...defaultEscapeConfig(), ...value, floors: value.floors ?? defaultEscapeConfig().floors };
  const set = (patch: Partial<EscapeConfig>) => onChange({ ...c, ...patch });
  const setFloor = (i: number, patch: Partial<Floor>) => set({ floors: c.floors.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const move = (i: number, d: number) => {
    const next = c.floors.slice();
    const [f] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + d)), 0, f);
    set({ floors: next });
  };
  return (
    <Stack>
      <CardSection title="The building">
        <Row>
          <Field label="Building name" hint="Shown above the floor name.">
            <Input value={c.buildingName} onChange={(e) => set({ buildingName: e.target.value })} />
          </Field>
          <Field label="The way out" hint="For your finish-screen copy.">
            <Input value={c.exitLabel} onChange={(e) => set({ exitLabel: e.target.value })} />
          </Field>
        </Row>
      </CardSection>
      <CardSection
        title={`Floors (${c.floors.length})`}
        description="One floor per section. Mark a stage as a checkpoint (Stages page) to start the next floor. Players only ever see the floors they’ve reached."
        actions={
          <Button size="sm" icon={<Plus />} onClick={() => set({ floors: [...c.floors, { id: `f${Math.random().toString(36).slice(2, 7)}`, name: `Floor ${c.floors.length}`, intro: '', style: 'office' }] })}>
            Add floor
          </Button>
        }
      >
        <Stack gap={12}>
          {c.floors.map((f, i) => (
            <div key={f.id} className={s.floorEdit}>
              <div className={s.floorThumb}>
                <Room style={f.style} doorOpen={false} />
                <span>{i === 0 ? 'G' : i}</span>
              </div>
              <Stack gap={8}>
                <Row>
                  <Field label="Name">
                    <Input value={f.name} onChange={(e) => setFloor(i, { name: e.target.value })} />
                  </Field>
                  <Field label="Room">
                    <Select value={f.style} onChange={(e) => setFloor(i, { style: e.target.value as RoomStyle })}>
                      {Object.entries(ROOM_STYLES).map(([id, st]) => (
                        <option key={id} value={id}>
                          {st.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </Row>
                <Field label="When they arrive">
                  <Input value={f.intro} onChange={(e) => setFloor(i, { intro: e.target.value })} placeholder="It smells like old books and older secrets." />
                </Field>
              </Stack>
              <div className={s.floorTools}>
                <IconButton size="sm" label="Move up" icon={<ArrowUp />} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton size="sm" label="Move down" icon={<ArrowDown />} disabled={i === c.floors.length - 1} onClick={() => move(i, 1)} />
                <IconButton size="sm" label="Remove floor" variant="dangerGhost" icon={<Trash2 />} onClick={() => set({ floors: c.floors.filter((_, j) => j !== i) })} />
              </div>
            </div>
          ))}
        </Stack>
      </CardSection>
    </Stack>
  );
}
