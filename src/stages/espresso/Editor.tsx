import { CardSection, Field, Input, NumberInput, Row, Select, Stack } from '../../ui';
import { Callout } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import type { EspressoPublic } from './index';

export default function EspressoEditor({ value, onChange }: EditorProps<EspressoPublic>) {
  const p = value.public;
  const set = (patch: Partial<EspressoPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  return (
    <CardSection title="The machine">
      <Stack gap={14}>
        <Row>
          <Field label="Machine name">
            <Input value={p.machineName} onChange={(e) => set({ machineName: e.target.value })} />
          </Field>
          <Field label="Perfect shots needed">
            <NumberInput integer min={1} max={10} value={p.shots} onChange={(v) => set({ shots: v ?? 1 })} />
          </Field>
          <Field label="How forgiving">
            <Select value={p.tolerance} onChange={(e) => set({ tolerance: e.target.value as EspressoPublic['tolerance'] })}>
              <option value="easy">Easy — wide sweet spot</option>
              <option value="normal">Normal</option>
              <option value="hard">Hard — barista mode</option>
            </Select>
          </Field>
        </Row>
        <Callout>
          Each team’s machine gets its own hidden sweet-spot grind (between 9 and 21). Coarser than that → fast, sour, low pressure. Finer → slow, bitter, high pressure. Keep the dose
          around 15–21g and tamp firmly (hold the button ~1.5s). You can see each team’s sweet spot on the stage’s live panel.
        </Callout>
      </Stack>
    </CardSection>
  );
}
