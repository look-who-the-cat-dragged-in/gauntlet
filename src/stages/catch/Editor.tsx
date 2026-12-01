import { CardSection, Field, Input, NumberInput, Row, Stack, Switch } from '../../ui';
import type { EditorProps } from '../types';
import type { CatchPublic } from './index';

export default function CatchEditor({ value, onChange }: EditorProps<CatchPublic>) {
  const p = value.public;
  const set = (patch: Partial<CatchPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  return (
    <CardSection title="The round">
      <Stack gap={14}>
        <Row>
          <Field label="What they’re catching">
            <Input value={p.itemName} onChange={(e) => set({ itemName: e.target.value })} />
          </Field>
          <Field label="Colour">
            <input type="color" value={p.color} onChange={(e) => set({ color: e.target.value })} />
          </Field>
        </Row>
        <Row>
          <Field label="Needed">
            <NumberInput integer min={1} max={200} value={p.target} onChange={(v) => set({ target: v ?? 30 })} />
          </Field>
          <Field label="Seconds">
            <NumberInput integer min={5} max={300} value={p.seconds} onChange={(v) => set({ seconds: v ?? 40 })} />
          </Field>
          <Field label="Speed (1–5)" hint="Higher = shorter blinks.">
            <NumberInput integer min={1} max={5} value={p.speed} onChange={(v) => set({ speed: v ?? 2 })} />
          </Field>
        </Row>
        <Switch checked={p.decoys} onCheckedChange={(decoys) => set({ decoys })} label="Decoys" hint="About 1 in 5 specks is a decoy that costs a point." />
        {p.decoys && (
          <Field label="Decoys are called">
            <Input value={p.decoyName} onChange={(e) => set({ decoyName: e.target.value })} />
          </Field>
        )}
      </Stack>
    </CardSection>
  );
}
