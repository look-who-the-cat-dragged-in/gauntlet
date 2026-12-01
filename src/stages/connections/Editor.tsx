import { CardSection, Field, Input, NumberInput, Row, Select, Stack } from '../../ui';
import type { EditorProps } from '../types';
import { LEVEL_COLORS, type ConnGroup, type ConnPublic, type ConnSecret } from './index';
import g from '../shared/games.module.css';

const LEVELS = ['Yellow · easiest', 'Green', 'Blue', 'Purple · trickiest'];

export default function ConnectionsEditor({ value, onChange }: EditorProps<ConnPublic, ConnSecret>) {
  const groups: ConnGroup[] = [0, 1, 2, 3].map((i) => value.secret.groups?.[i] ?? { name: '', words: ['', '', '', ''], level: i as ConnGroup['level'] });
  const setGroup = (i: number, patch: Partial<ConnGroup>) => onChange({ ...value, secret: { groups: groups.map((x, j) => (j === i ? { ...x, ...patch } : x)) } });
  return (
    <Stack>
      <CardSection title="Rules">
        <Field label="Mistakes allowed" hint="Run out and the board resets (found groups are lost).">
          <NumberInput integer min={1} max={10} value={value.public.mistakes} onChange={(v) => onChange({ ...value, public: { ...value.public, mistakes: v ?? 4 } })} />
        </Field>
      </CardSection>
      <CardSection title="The four groups" description="Words are shown in capitals. Red herrings — words that look like they fit two groups — are what make it fun.">
        <Stack gap={10}>
          {groups.map((grp, i) => (
            <div key={i} className={g.editItem} style={{ borderLeft: `6px solid ${LEVEL_COLORS[grp.level]}` }}>
              <Row>
                <Field label={`Group ${i + 1}: the connection`}>
                  <Input value={grp.name} onChange={(e) => setGroup(i, { name: e.target.value })} placeholder="Things Dad says at Home Depot" />
                </Field>
                <Field label="Colour">
                  <Select value={grp.level} onChange={(e) => setGroup(i, { level: Number(e.target.value) as ConnGroup['level'] })}>
                    {LEVELS.map((l, k) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
              </Row>
              <Row min={120}>
                {grp.words.map((w, k) => (
                  <Input key={k} value={w} onChange={(e) => setGroup(i, { words: grp.words.map((x, j) => (j === k ? e.target.value : x)) })} placeholder={`Word ${k + 1}`} />
                ))}
              </Row>
            </div>
          ))}
        </Stack>
      </CardSection>
    </Stack>
  );
}
