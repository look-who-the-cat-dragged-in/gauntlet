import { Plus, Trash2, UserRound } from 'lucide-react';
import { Button, CardSection, Field, IconButton, Input, Row, Select, Stack } from '../../ui';
import { AttemptLimitField, Callout, ImageListEditor } from '../shared/EditorKit';
import { newId } from '../shared/play';
import type { EditorProps } from '../types';
import type { IslandConfig } from '../../themes/types';
import { CardFace } from './Card';
import type { MatchCard, MatchPublic, MatchSecret } from './index';
import g from '../shared/games.module.css';

/** Each row is one correct pair. Players see the right column shuffled. */
export default function MatchEditor({ value, onChange, campaign }: EditorProps<MatchPublic, MatchSecret>) {
  const p = value.public;
  const pairs = value.secret.pairs ?? {};
  const rows = (p.left ?? []).map((l) => ({ l, r: p.right.find((x) => x.id === pairs[l.id]) ?? null }));
  const residents = campaign?.theme === 'island' ? ((campaign.themeConfig as IslandConfig).residents ?? []) : [];

  const write = (next: { l: MatchCard; r: MatchCard }[], patch: Partial<MatchPublic> = {}) =>
    onChange({
      public: { ...p, ...patch, left: next.map((x) => x.l), right: next.map((x) => x.r) },
      secret: { ...value.secret, pairs: Object.fromEntries(next.map((x) => [x.l.id, x.r.id])) },
    });
  const full = rows.map((x) => ({ l: x.l, r: x.r ?? { id: newId('r'), label: '', note: '', image: null } }));
  const setCard = (i: number, side: 'l' | 'r', patch: Partial<MatchCard>) => write(full.map((x, j) => (j === i ? { ...x, [side]: { ...x[side], ...patch } } : x)));

  const cardEditor = (i: number, side: 'l' | 'r', c: MatchCard) => (
    <Stack gap={8}>
      <div className={g.editRow}>
        <Input value={c.label} onChange={(e) => setCard(i, side, { label: e.target.value })} placeholder={side === 'l' ? 'Name' : 'Their match'} />
      </div>
      <Input value={c.note} onChange={(e) => setCard(i, side, { note: e.target.value })} placeholder="Hint (optional)" />
      {residents.length > 0 && (
        <Select
          value=""
          onChange={(e) => {
            const r = residents.find((x) => x.id === e.target.value);
            if (r) setCard(i, side, { label: c.label || r.name, look: r.look });
          }}
        >
          <option value="">Use an island resident’s look…</option>
          {residents.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      )}
      {c.look ? (
        <div className={g.editRow}>
          <CardFace c={c} />
          <IconButton size="sm" label="Remove look" icon={<UserRound />} onClick={() => setCard(i, side, { look: null })} />
        </div>
      ) : (
        <ImageListEditor images={c.image ? [c.image] : []} onChange={(imgs) => setCard(i, side, { image: imgs[imgs.length - 1] ?? null })} max={2} captions={false} />
      )}
    </Stack>
  );

  return (
    <Stack>
      <CardSection title="Columns">
        <Stack gap={14}>
          <Row>
            <Field label="Left column title">
              <Input value={p.leftTitle} onChange={(e) => write(full, { leftTitle: e.target.value })} />
            </Field>
            <Field label="Right column title">
              <Input value={p.rightTitle} onChange={(e) => write(full, { rightTitle: e.target.value })} />
            </Field>
            <Field label="A finished pair is a…" hint="“couple”, “delivery”…">
              <Input value={p.pairWord} onChange={(e) => write(full, { pairWord: e.target.value })} />
            </Field>
          </Row>
          <Row>
            <Field label="After each try they see">
              <Select value={p.feedback} onChange={(e) => write(full, { feedback: e.target.value as MatchPublic['feedback'] })}>
                <option value="count">How many pairs are right</option>
                <option value="pairs">Which pairs are right</option>
              </Select>
            </Field>
            <AttemptLimitField value={value.secret.attemptsPerMinute} onChange={(attemptsPerMinute) => onChange({ ...value, secret: { ...value.secret, attemptsPerMinute } })} />
          </Row>
        </Stack>
      </CardSection>
      <CardSection
        title={`Pairs (${full.length})`}
        actions={
          <Button size="sm" icon={<Plus />} onClick={() => write([...full, { l: { id: newId('l'), label: '', note: '', image: null }, r: { id: newId('r'), label: '', note: '', image: null } }])}>
            Add pair
          </Button>
        }
      >
        <Stack gap={10}>
          <Callout>Each row is a correct pair. The right-hand cards are shuffled for players.</Callout>
          {full.map((x, i) => (
            <div key={x.l.id} className={g.editItem}>
              <div className={g.editRow}>
                <span className={g.num}>{i + 1}</span>
                <IconButton size="sm" label="Remove pair" variant="dangerGhost" icon={<Trash2 />} onClick={() => write(full.filter((_, j) => j !== i))} />
              </div>
              <Row>
                {cardEditor(i, 'l', x.l)}
                {cardEditor(i, 'r', x.r)}
              </Row>
            </div>
          ))}
        </Stack>
      </CardSection>
    </Stack>
  );
}
