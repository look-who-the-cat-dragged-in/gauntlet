import { CardSection, Field, Input, Stack } from '../../ui';
import { ImageListEditor } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import type { PagePublic } from './index';

export default function PageEditor({ value, onChange }: EditorProps<PagePublic, Record<string, never>>) {
  const p = value.public;
  const set = (patch: Partial<PagePublic>) => onChange({ ...value, public: { ...p, ...patch } });
  return (
    <Stack>
      <CardSection title="Photos" description="Optional. Shown under the text; tap to open full screen.">
        <ImageListEditor images={p.images ?? []} onChange={(images) => set({ images })} />
      </CardSection>
      <CardSection title="Button">
        <Field label="Label" hint="Pressing it completes the page.">
          <Input value={p.buttonLabel ?? ''} onChange={(e) => set({ buttonLabel: e.target.value })} placeholder="Continue" />
        </Field>
      </CardSection>
    </Stack>
  );
}
