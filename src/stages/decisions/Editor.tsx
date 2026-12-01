import { Plus, Trash2 } from 'lucide-react';
import { Button, CardSection, Field, IconButton, Input, NumberInput, Row, Select, Stack, Switch } from '../../ui';
import { Callout } from '../shared/EditorKit';
import { newId } from '../shared/play';
import type { IslandConfig } from '../../themes/types';
import type { EditorProps } from '../types';
import type { DecisionCard, DecisionsPublic, DecisionsSecret, Meter } from './index';
import g from '../shared/games.module.css';

export default function DecisionsEditor({ value, onChange, campaign }: EditorProps<DecisionsPublic, DecisionsSecret>) {
  const p = value.public;
  const cards = value.secret.cards ?? [];
  const meters = p.meters ?? [];
  const residents = campaign?.theme === 'island' ? ((campaign.themeConfig as IslandConfig).residents ?? []) : [];
  const setP = (patch: Partial<DecisionsPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  const setCards = (next: DecisionCard[]) => onChange({ ...value, secret: { cards: next } });
  const setCard = (id: string, patch: Partial<DecisionCard>) => setCards(cards.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const setMeter = (i: number, patch: Partial<Meter>) => setP({ meters: meters.map((m, j) => (j === i ? { ...m, ...patch } : m)) });

  return (
    <Stack>
      <CardSection title="Rules">
        <Stack gap={14}>
          <Row>
            <Field label="Decisions per run">
              <NumberInput integer min={1} max={60} value={p.rounds} onChange={(v) => setP({ rounds: v ?? 10 })} />
            </Field>
            <Field label="Meter that has to end high">
              <Select value={p.goal?.meter ?? ''} onChange={(e) => setP({ goal: { ...p.goal, meter: e.target.value } })}>
                {meters.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.emoji} {m.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="…at least">
              <NumberInput integer min={1} max={100} value={p.goal?.target} onChange={(v) => setP({ goal: { ...p.goal, target: v ?? 50 } })} />
            </Field>
          </Row>
          <Switch checked={p.failAtZero} onCheckedChange={(failAtZero) => setP({ failAtZero })} label="Any meter at zero ends the run" />
        </Stack>
      </CardSection>
      <CardSection title="Meters" description="Each runs 0–100." actions={<Button size="sm" icon={<Plus />} onClick={() => setP({ meters: [...meters, { id: newId('m'), label: 'New meter', emoji: '⭐', start: 50 }] })}>Add meter</Button>}>
        <Stack gap={8}>
          {meters.map((m, i) => (
            <div key={m.id} className={g.editRow}>
              <Input value={m.label} onChange={(e) => setMeter(i, { label: e.target.value })} />
              <div style={{ width: 70 }}>
                <Input value={m.emoji} onChange={(e) => setMeter(i, { emoji: e.target.value })} aria-label="Emoji" />
              </div>
              <div style={{ width: 90 }}>
                <NumberInput integer min={1} max={100} value={m.start} onChange={(v) => setMeter(i, { start: v ?? 50 })} suffix="start" />
              </div>
              <IconButton size="sm" label="Remove meter" variant="dangerGhost" icon={<Trash2 />} onClick={() => setP({ meters: meters.filter((_, j) => j !== i) })} />
            </div>
          ))}
        </Stack>
      </CardSection>
      <CardSection
        title={`Cards (${cards.length})`}
        description="Each run deals a random handful. Inside jokes and Dad’s greatest stories go here."
        actions={
          <Button
            size="sm"
            icon={<Plus />}
            onClick={() =>
              setCards([
                ...cards,
                { id: newId('c'), who: '', emoji: '🙋', look: null, text: '', choices: [{ label: '', effects: {}, reply: '' }, { label: '', effects: {}, reply: '' }] },
              ])
            }
          >
            Add card
          </Button>
        }
      >
        <Stack gap={10}>
          <Callout>Effects are hidden from players until they choose. Positive numbers raise a meter, negative lower it.</Callout>
          {cards.map((c) => (
            <div key={c.id} className={g.editItem}>
              <div className={g.editRow}>
                <Input value={c.who} onChange={(e) => setCard(c.id, { who: e.target.value })} placeholder="Who’s asking" />
                <div style={{ width: 70 }}>
                  <Input value={c.emoji} onChange={(e) => setCard(c.id, { emoji: e.target.value })} aria-label="Emoji" />
                </div>
                {residents.length > 0 && (
                  <Select value="" onChange={(e) => { const r = residents.find((x) => x.id === e.target.value); if (r) setCard(c.id, { who: c.who || r.name, look: r.look }); }} style={{ width: 150 }}>
                    <option value="">Resident look…</option>
                    {residents.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                )}
                <IconButton size="sm" label="Delete card" variant="dangerGhost" icon={<Trash2 />} onClick={() => setCards(cards.filter((x) => x.id !== c.id))} />
              </div>
              <Input value={c.text} onChange={(e) => setCard(c.id, { text: e.target.value })} placeholder="The problem they bring you" />
              {c.choices.map((ch, k) => (
                <div key={k} style={{ paddingLeft: 12, borderLeft: '2px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className={g.editRow}>
                    <Input value={ch.label} onChange={(e) => setCard(c.id, { choices: c.choices.map((x, j) => (j === k ? { ...x, label: e.target.value } : x)) })} placeholder={`Choice ${k + 1}`} />
                    {c.choices.length > 2 && <IconButton size="sm" label="Remove choice" icon={<Trash2 />} onClick={() => setCard(c.id, { choices: c.choices.filter((_, j) => j !== k) })} />}
                  </div>
                  <Row min={90}>
                    {meters.map((m) => (
                      <NumberInput
                        key={m.id}
                        integer
                        min={-100}
                        max={100}
                        value={ch.effects?.[m.id] ?? null}
                        placeholder={`${m.emoji} ±`}
                        onChange={(v) => setCard(c.id, { choices: c.choices.map((x, j) => (j === k ? { ...x, effects: Object.fromEntries(Object.entries({ ...x.effects, [m.id]: v ?? 0 }).filter(([, n]) => n)) } : x)) })}
                      />
                    ))}
                  </Row>
                  <Input value={ch.reply} onChange={(e) => setCard(c.id, { choices: c.choices.map((x, j) => (j === k ? { ...x, reply: e.target.value } : x)) })} placeholder="What happens next (shown after they pick it)" />
                </div>
              ))}
              {c.choices.length < 3 && (
                <div>
                  <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => setCard(c.id, { choices: [...c.choices, { label: '', effects: {}, reply: '' }] })}>
                    Add a third choice
                  </Button>
                </div>
              )}
            </div>
          ))}
        </Stack>
      </CardSection>
    </Stack>
  );
}
