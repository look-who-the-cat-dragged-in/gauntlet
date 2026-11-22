import { CardSection, Field, Input, Row, Segmented, Stack } from '../../ui';
import { ImageListEditor, MarkdownField } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import type { InterstitialPublic, InterstitialTone } from './index';

export default function InterstitialEditor({ value, onChange }: EditorProps<InterstitialPublic, Record<string, never>>) {
  const p = value.public;
  const set = (patch: Partial<InterstitialPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  return (
    <Stack>
      <CardSection title="Message" description="The stage title appears as a small label above the headline.">
        <Stack>
          <Field label="Headline" hint="Tokens work here too, e.g. “{percent}% of the way there.”">
            <Input value={p.heading} onChange={(e) => set({ heading: e.target.value })} placeholder="Halfway there." />
          </Field>
          <MarkdownField label="Body" value={p.body} onChange={(body) => set({ body })} tokens rows={4} />
          <Row>
            <Field label="Button label">
              <Input value={p.buttonLabel} onChange={(e) => set({ buttonLabel: e.target.value })} placeholder="Continue" />
            </Field>
            <Field label="Mood">
              <Segmented<InterstitialTone>
                value={p.tone ?? 'calm'}
                onChange={(tone) => set({ tone })}
                options={[
                  { value: 'calm', label: 'Calm' },
                  { value: 'taunt', label: 'Taunt' },
                  { value: 'celebrate', label: 'Celebrate' },
                ]}
              />
            </Field>
          </Row>
        </Stack>
      </CardSection>
      <CardSection title="Image" description="Optional.">
        <ImageListEditor images={p.image ? [p.image] : []} onChange={(imgs) => set({ image: imgs[imgs.length - 1] ?? null })} max={2} captions={false} />
      </CardSection>
    </Stack>
  );
}
