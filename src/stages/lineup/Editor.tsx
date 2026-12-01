import { CardSection, Field, NumberInput, Row, Stack, Switch } from '../../ui';
import { MarkdownField } from '../shared/EditorKit';
import type { IslandConfig } from '../../themes/types';
import type { EditorProps } from '../types';
import type { LineupPublic } from './index';

export default function LineupEditor({ value, onChange, campaign }: EditorProps<LineupPublic>) {
  const p = value.public;
  const set = (patch: Partial<LineupPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  const residents = campaign?.theme === 'island' ? ((campaign.themeConfig as IslandConfig).residents ?? []) : [];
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
        {residents.length > 0 ? (
          <Switch
            checked={(p.people?.length ?? 0) > 0}
            onCheckedChange={(on) => set({ people: on ? residents.map((r) => ({ name: r.name, look: r.look })) : [] })}
            label={`Use the island’s residents as suspects (${residents.length})`}
            hint="Off: a random crowd. Switch off and on again to pick up resident changes."
          />
        ) : (
          <span style={{ fontSize: 13, color: 'var(--text-3)' }}>Suspects are a random crowd (in an island puzzle you can use the residents instead).</span>
        )}
      </Stack>
    </CardSection>
  );
}
