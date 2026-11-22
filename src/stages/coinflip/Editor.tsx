import { useMemo, useState } from 'react';
import { fmtDuration, fmtInt } from '../../lib/format';
import { CardSection, Field, NumberInput, Row, Stack } from '../../ui';
import { Callout, Stat, Stats, editorStyles as es } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import type { CoinPublic, CoinSecret } from './index';
import { oneIn, summarize } from './odds';

export default function CoinEditor({ value, onChange }: EditorProps<CoinPublic, CoinSecret>) {
  const p = value.public;
  const sec = value.secret;
  const streak = Math.max(1, p.streak || 1);
  const minMs = Math.max(200, sec.minIntervalMs || 900);
  // A realistic human pace: the enforced gap plus a beat to decide and tap.
  const [pace, setPace] = useState<number | null>(Math.round(60_000 / (minMs + 1100)));
  const perMin = Math.max(1, Math.min(pace ?? 1, Math.floor(60_000 / minMs)));
  const odds = useMemo(() => summarize(streak), [streak]);
  const at = (flips: number) => fmtDuration((flips / perMin) * 60);

  return (
    <Stack>
      <CardSection title="Rules">
        <Row>
          <Field label="Correct calls in a row" hint="One wrong call resets the streak to zero.">
            <NumberInput integer min={1} max={60} value={p.streak} onChange={(v) => onChange({ ...value, public: { ...p, streak: v ?? 1 } })} />
          </Field>
          <Field label="Minimum time between flips" hint="Stops scripted rapid-fire flipping.">
            <NumberInput integer min={200} value={sec.minIntervalMs} onChange={(v) => onChange({ ...value, secret: { ...sec, minIntervalMs: v ?? 900 } })} suffix="ms" />
          </Field>
        </Row>
      </CardSection>

      <CardSection title="The odds" description="What this streak length means in practice.">
        <Stack>
          <Stats>
            <Stat label="Any given run" value={oneIn(odds.chancePerAttempt)} sub={`${(odds.chancePerAttempt * 100).toPrecision(2)}% chance`} />
            <Stat label="Flips expected" value={fmtInt(odds.expected)} sub={`≈ ${at(odds.expected)} at your pace`} />
            <Stat label="Lucky (10%)" value={fmtInt(odds.p10)} sub={`≈ ${at(odds.p10)}`} />
            <Stat label="Typical (50%)" value={fmtInt(odds.p50)} sub={`≈ ${at(odds.p50)}`} />
            <Stat label="Unlucky (90%)" value={fmtInt(odds.p90)} sub={`≈ ${at(odds.p90)}`} />
          </Stats>
          <Field label="Assumed pace" hint={`Max possible with your minimum gap: ${Math.floor(60_000 / minMs)} flips/min.`}>
            <NumberInput integer min={1} value={pace} onChange={setPace} suffix="/ min" />
          </Field>
          <OddsTable streak={streak} perMin={perMin} />
          {odds.expected / perMin > 60 * 24 * 7 && (
            <Callout tone="warn">
              At this pace the <strong>average</strong> player needs over a week of nonstop flipping. That’s a lot, even for a nemesis.
            </Callout>
          )}
          <Callout>
            Every flip is decided on the server with a cryptographic random number <em>after</em> the call arrives, so there’s nothing to predict
            or tamper with.
          </Callout>
        </Stack>
      </CardSection>
    </Stack>
  );
}

function OddsTable({ streak, perMin }: { streak: number; perMin: number }) {
  const rows = [streak - 2, streak - 1, streak, streak + 1, streak + 2].filter((n) => n >= 1 && n <= 60);
  return (
    <div className={es.tableWrap}>
      <table className={es.table}>
        <thead>
          <tr>
            <th>Streak</th>
            <th>Expected flips</th>
            <th>Typical time</th>
            <th>Unlucky (90%)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((n) => {
            const o = summarize(n);
            return (
              <tr key={n} className={n === streak ? es.current : undefined}>
                <td>{n}</td>
                <td>{fmtInt(o.expected)}</td>
                <td>{fmtDuration((o.p50 / perMin) * 60)}</td>
                <td>{fmtDuration((o.p90 / perMin) * 60)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
