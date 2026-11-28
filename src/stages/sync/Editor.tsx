import { fmtDuration } from '../../lib/format';
import { CardSection, Field, Input, NumberInput, Row, Stack } from '../../ui';
import { Callout } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import type { SyncPublic, SyncSecret } from './index';
import { SIGMA_MS, syncOdds } from './odds';
import es from '../shared/stage.module.css';

const PRESETS = [250, 150, 100, 60, 30, 15];

export default function SyncEditor({ value, onChange }: EditorProps<SyncPublic, SyncSecret>) {
  const p = value.public;
  const sec = value.secret;
  const set = (patch: Partial<SyncPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  const odds = syncOdds(p.toleranceMs, p.rounds);

  return (
    <Stack>
      <CardSection title="The press" description="Every member of the team presses their own button. The gap between the first and last press must be within the tolerance.">
        <Stack>
          <Row>
            <Field label="Tolerance" hint="100 ms = a tenth of a second.">
              <NumberInput integer min={1} max={5000} value={p.toleranceMs} onChange={(v) => set({ toleranceMs: v ?? 100 })} suffix="ms" />
            </Field>
            <Field label="In a row" hint="Successes needed back to back. A miss resets it.">
              <NumberInput integer min={1} max={20} value={p.rounds} onChange={(v) => set({ rounds: v ?? 1 })} />
            </Field>
          </Row>
          <Row>
            <Field label="Button label">
              <Input value={p.label} onChange={(e) => set({ label: e.target.value })} placeholder="Now" />
            </Field>
            <Field label="Wait for the others" hint="How long one press waits for the rest before it expires.">
              <NumberInput
                integer
                min={1000}
                max={30000}
                value={sec.windowMs ?? 4000}
                onChange={(v) => onChange({ ...value, secret: { ...sec, windowMs: v ?? 4000 } })}
                suffix="ms"
              />
            </Field>
          </Row>
        </Stack>
      </CardSection>

      <CardSection title="How hard is that?" description={`Assumes two people counting down out loud, with about ${SIGMA_MS} ms of combined wobble.`}>
        <Stack gap={12}>
          <div className={es.stats}>
            <div className={es.stat}>
              <div className={es.statLabel}>Chance per try</div>
              <div className={es.statValue}>{Math.round(odds.chance * 100)}%</div>
            </div>
            <div className={es.stat}>
              <div className={es.statLabel}>Expected tries</div>
              <div className={es.statValue}>{Number.isFinite(odds.tries) ? Math.ceil(odds.tries) : '∞'}</div>
            </div>
            <div className={es.stat}>
              <div className={es.statLabel}>Typical time</div>
              <div className={es.statValue}>{fmtDuration(odds.minutes * 60)}</div>
              <div className={es.statSub}>unlucky: {fmtDuration(odds.highMinutes * 60)}</div>
            </div>
          </div>
          <div className={es.tableWrap}>
          <table className={es.table}>
            <thead>
              <tr>
                <th>Tolerance</th>
                <th>Per try</th>
                <th>Typical ({p.rounds} in a row)</th>
              </tr>
            </thead>
            <tbody>
              {PRESETS.map((t) => {
                const o = syncOdds(t, p.rounds);
                return (
                  <tr key={t} className={t === p.toleranceMs ? es.current : undefined} onClick={() => set({ toleranceMs: t })} style={{ cursor: 'pointer' }}>
                    <td>{t} ms</td>
                    <td>{Math.round(o.chance * 100)}%</td>
                    <td>{fmtDuration(o.minutes * 60)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
          <Callout>
            Phones sync their clocks with the server before every attempt, so slow signal doesn’t count against them. A solo or preview player is a
            team of one: a single press always passes. Try it for real with a two-person playtest team.
          </Callout>
        </Stack>
      </CardSection>
    </Stack>
  );
}
