import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { fmtDuration, fmtInt } from '../../lib/format';
import { Button, CardSection, Field, IconButton, NumberInput, Row, Segmented, Select, Stack } from '../../ui';
import { Callout, Stat, Stats, editorStyles as es } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import type { PasscodePublic, PasscodeSecret, PasscodeTier } from './index';
import { bestUnit, crackOdds, DURATION_UNITS, type UnitId } from './odds';

export default function PasscodeEditor({ value, onChange }: EditorProps<PasscodePublic, PasscodeSecret>) {
  const p = value.public;
  const sec = value.secret;
  const set = (patch: Partial<PasscodePublic>) => onChange({ ...value, public: { ...p, ...patch } });
  const limit = Math.max(1, sec.attemptsPerMinute || 30);
  const [pace, setPace] = useState<number | null>(Math.min(limit, 20));
  const perMin = Math.max(1, Math.min(pace ?? 1, limit));

  return (
    <Stack>
      <CardSection title="Lock" description="Codes are random, generated on the server and re-rolled automatically. You never have to reset anything.">
        <Stack>
          <Segmented<'fixed' | 'choice'>
            value={p.mode}
            onChange={(mode) => set({ mode, tiers: mode === 'choice' && !p.tiers.length ? [{ digits: 2, seconds: 60 }, { digits: 4, seconds: 3600 }] : p.tiers })}
            options={[
              { value: 'fixed', label: 'Fixed code' },
              { value: 'choice', label: 'Player chooses' },
            ]}
          />
          {p.mode === 'fixed' ? (
            <Row>
              <Field label="Digits" hint="1–12.">
                <NumberInput integer min={1} max={12} value={p.digits} onChange={(v) => set({ digits: clampDigits(v) })} />
              </Field>
              <Field label="New code every" hint="When it runs out, a fresh code replaces the old one.">
                <DurationInput seconds={p.intervalSeconds} onChange={(intervalSeconds) => set({ intervalSeconds })} />
              </Field>
            </Row>
          ) : (
            <TiersEditor tiers={p.tiers} onChange={(tiers) => set({ tiers })} />
          )}
          <Field label="Guesses per minute" hint="Server-enforced cap. Keeps a script from out-guessing a human by much.">
            <NumberInput integer min={1} max={600} value={sec.attemptsPerMinute} onChange={(v) => onChange({ ...value, secret: { attemptsPerMinute: v ?? 30 } })} suffix="/ min" />
          </Field>
        </Stack>
      </CardSection>

      <CardSection title="The odds" description="Assumes they guess systematically and never repeat a code within a round.">
        <Stack>
          <Field label="Assumed pace" hint={`Can’t exceed your cap of ${limit}/min. Fast, focused typing is ~20–30/min.`}>
            <NumberInput integer min={1} value={pace} onChange={setPace} suffix="/ min" />
          </Field>
          {p.mode === 'fixed' ? (
            <FixedOdds digits={p.digits} seconds={p.intervalSeconds} perMin={perMin} />
          ) : (
            <TierOdds tiers={p.tiers} perMin={perMin} />
          )}
          <Callout>
            You can always see each player’s live code on their page in the control panel — handy for testing (or mercy).
          </Callout>
        </Stack>
      </CardSection>
    </Stack>
  );
}

const clampDigits = (v: number | null) => Math.max(1, Math.min(12, v ?? 4));

function FixedOdds({ digits, seconds, perMin }: { digits: number; seconds: number; perMin: number }) {
  const o = crackOdds(digits, seconds, perMin);
  return (
    <>
      <Stats>
        <Stat label="Combinations" value={fmtInt(o.combos)} />
        <Stat label="Guesses per round" value={fmtInt(o.guessesPerWindow)} sub={`${(o.coverage * 100).toPrecision(3)}% of all codes`} />
        <Stat
          label="Chance per round"
          value={o.coverage >= 1 ? 'Certain' : `1 in ${fmtInt(Math.round(1 / Math.max(o.coverage, 1e-12)))}`}
        />
        <Stat label="Expected time" value={Number.isFinite(o.expectedSeconds) ? fmtDuration(o.expectedSeconds) : 'Never'} sub="of focused guessing" />
      </Stats>
      {o.coverage >= 1 && (
        <Callout tone="warn">They can try every code before it changes, so this lock is guaranteed to fall within one round.</Callout>
      )}
    </>
  );
}

function TierOdds({ tiers, perMin }: { tiers: PasscodeTier[]; perMin: number }) {
  return (
    <div className={es.tableWrap}>
      <table className={es.table}>
        <thead>
          <tr>
            <th>Lock</th>
            <th>Combos</th>
            <th>Per round</th>
            <th>Chance / round</th>
            <th>Expected</th>
          </tr>
        </thead>
        <tbody>
          {tiers.map((t, i) => {
            const o = crackOdds(t.digits, t.seconds, perMin);
            return (
              <tr key={i}>
                <td>
                  {t.digits}d · {fmtDuration(t.seconds)}
                </td>
                <td>{fmtInt(o.combos)}</td>
                <td>{fmtInt(o.guessesPerWindow)}</td>
                <td>{o.coverage >= 1 ? 'Certain' : `${(o.coverage * 100).toPrecision(2)}%`}</td>
                <td>{Number.isFinite(o.expectedSeconds) ? fmtDuration(o.expectedSeconds) : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TiersEditor({ tiers, onChange }: { tiers: PasscodeTier[]; onChange: (t: PasscodeTier[]) => void }) {
  const update = (i: number, patch: Partial<PasscodeTier>) => onChange(tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  return (
    <Field label="Locks to choose from" hint="Shown to the player in this order. Each round gets a fresh code.">
      <Stack gap={10}>
        {tiers.map((t, i) => (
          <div key={i} className={es.tierRow}>
            <Field label={i === 0 ? 'Digits' : undefined}>
              <NumberInput integer min={1} max={12} value={t.digits} onChange={(v) => update(i, { digits: clampDigits(v) })} />
            </Field>
            <Field label={i === 0 ? 'Time limit' : undefined} className="">
              <DurationInput seconds={t.seconds} onChange={(seconds) => update(i, { seconds })} />
            </Field>
            <span className={es.muted} style={{ alignSelf: 'center' }}>
              {fmtInt(10 ** t.digits)} codes
            </span>
            <IconButton label="Remove lock" icon={<Trash2 />} variant="dangerGhost" onClick={() => onChange(tiers.filter((_, j) => j !== i))} disabled={tiers.length <= 1} />
          </div>
        ))}
        <div>
          <Button size="sm" icon={<Plus />} onClick={() => onChange([...tiers, { digits: Math.min(12, (tiers.at(-1)?.digits ?? 3) + 1), seconds: (tiers.at(-1)?.seconds ?? 600) * 4 }])}>
            Add lock
          </Button>
        </div>
      </Stack>
    </Field>
  );
}

function DurationInput({ seconds, onChange }: { seconds: number; onChange: (s: number) => void }) {
  const initial = bestUnit(seconds || 60);
  const [unit, setUnit] = useState<UnitId>(initial.unit);
  const factor = DURATION_UNITS.find((u) => u.id === unit)!.seconds;
  const shown = Math.round((seconds / factor) * 100) / 100;
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <NumberInput min={1} value={shown} onChange={(v) => onChange(Math.max(5, Math.round((v ?? 1) * factor)))} />
      <Select value={unit} onChange={(e) => setUnit(e.target.value as UnitId)} style={{ width: 130, flex: 'none' }} aria-label="Unit">
        {DURATION_UNITS.map((u) => (
          <option key={u.id} value={u.id}>
            {u.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
