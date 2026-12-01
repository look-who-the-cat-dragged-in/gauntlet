import { CardSection, Field, Input, NumberInput, Row, Stack } from '../../ui';
import type { EditorProps } from '../types';
import type { RocksPublic } from './index';

export default function RocksEditor({ value, onChange }: EditorProps<RocksPublic>) {
  const p = value.public;
  const set = (patch: Partial<RocksPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  return (
    <CardSection title="The load">
      <Stack gap={14}>
        <Row>
          <Field label="Rocks" hint="Up to 400. Every one has to be moved by hand.">
            <NumberInput integer min={1} max={400} value={p.count} onChange={(v) => set({ count: v ?? 80 })} />
          </Field>
          <Field label="Smallest rock" hint="The bed is about 560 units wide.">
            <NumberInput integer min={10} max={120} value={p.minSize} onChange={(v) => set({ minSize: v ?? 22 })} />
          </Field>
          <Field label="Biggest rock">
            <NumberInput integer min={10} max={160} value={p.maxSize} onChange={(v) => set({ maxSize: v ?? 58 })} />
          </Field>
          <Field label="Truck colour">
            <input type="color" value={p.truckColor} onChange={(e) => set({ truckColor: e.target.value })} />
          </Field>
        </Row>
        <Field label="When the truck drives off">
          <Input value={p.doneText} onChange={(e) => set({ doneText: e.target.value })} />
        </Field>
      </Stack>
    </CardSection>
  );
}
