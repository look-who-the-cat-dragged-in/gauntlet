import { CardSection, Field, Input, Stack, type ConfigEditorProps } from '../../sdk';
import type { SkeletonConfig } from './types';

/** Shown on the puzzle's settings page under "Style". `value` already has defaults filled in. */
export default function SkeletonConfigEditor({ value, onChange }: ConfigEditorProps<SkeletonConfig>) {
  return (
    <CardSection title="Notice board">
      <Stack>
        <Field label="Board name">
          <Input value={value.boardName} onChange={(e) => onChange({ ...value, boardName: e.target.value })} />
        </Field>
        <Field label="Pin colour">
          <Input type="color" value={value.pinColour} onChange={(e) => onChange({ ...value, pinColour: e.target.value })} />
        </Field>
      </Stack>
    </CardSection>
  );
}
