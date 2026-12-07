import { CardSection, Field, NumberInput, Row, Stack, Switch } from '../../ui';
import { MarkdownField } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import type { LineupPublic } from './index';

export default function LineupEditor({ value, onChange, campaign }: EditorProps<LineupPublic>) {
  const p = value.public;
  const set = (patch: Partial<LineupPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  // Characters lent by the puzzle's style (empty for styles without any).
  const cast = (campaign?.cast ?? []).filter((c) => c.look);
  return (
    <CardSection title="The lineup">
      <Stack gap={14}>
        <MarkdownField label="The story" value={p.prompt} onChange={(prompt) => set({ prompt })} rows={2} tokens />
        <Row>
          <Field label="Rounds in a row to win">
            <NumberInput integer min={1} max={20} value={p.rounds} onChange={(v) => set({ rounds: v ?? 5 })} />
          </Field>
          <Field label="Suspects per lineup">
            <NumberInput integer min={3} max={12} value={p.size} onChange={(v) => set({ size: v ?? 7 })} />
          </Field>
        </Row>
        {cast.length > 0 ? (
          <Switch
            checked={(p.people?.length ?? 0) > 0}
            onCheckedChange={(on) => set({ people: on ? cast.map((r) => ({ name: r.name, look: r.look! })) : [] })}
            label={`Use this puzzle’s characters as suspects (${cast.length})`}
            hint="Off: a random crowd. Switch off and on again to pick up changes to the characters."
          />
        ) : (
          <span style={{ fontSize: 13, color: 'var(--text-3)' }}>Suspects are a random crowd. Puzzles whose style has characters can use those instead.</span>
        )}
      </Stack>
    </CardSection>
  );
}
