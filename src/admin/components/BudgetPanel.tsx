import { CircleAlert, Gauge, Info, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { fmtDuration } from '../../lib/format';
import { Badge, Button, CardSection, NumberInput, Segmented } from '../../ui';
import { adminApi, useGmMutation, type PlayMode, type StageListItem } from '../api';
import { computeBudget } from '../budget';
import { stageLink } from './ActivityFeed';
import { StageIcon } from './bits';
import s from '../admin.module.css';

const fmt = (m: number) => (Number.isFinite(m) ? fmtDuration(m * 60) : '∞');

/**
 * "Will this take 2–3 hours?" — the forecast for the whole game: one person
 * alone vs. the team working in parallel, against your target, with warnings
 * for anything that blows the budget or depends heavily on luck.
 */
export function BudgetPanel({ stages, mode, targetMinutes, campaignId }: { stages: StageListItem[]; mode: PlayMode; targetMinutes: number; campaignId: string }) {
  const [team, setTeam] = useState(2);
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<number | null>(targetMinutes);
  // v3: each puzzle has its own time budget.
  const save = useGmMutation((minutes: number) => adminApi.saveCampaign(campaignId, { targetMinutes: minutes }), { success: 'Target saved' });
  const b = computeBudget(stages, mode, team, targetMinutes);
  const ratio = targetMinutes ? b.teamMinutes / targetMinutes : 0;
  const tone = ratio > 1.15 ? 'danger' : ratio < 0.5 ? 'info' : 'success';

  return (
    <CardSection
      title="Time budget"
      icon={<Gauge />}
      description={`Forecast for a team working in parallel${mode === 'board' ? ' (sections run one after another)' : ' — path mode, so one stage at a time'}.`}
      actions={<Segmented<string> value={String(team)} onChange={(v) => setTeam(Number(v))} options={[{ value: '1', label: 'Solo' }, { value: '2', label: 'Team of 2' }, { value: '3', label: '3' }]} />}
    >
      <div className={s.budgetTop}>
        <div className={s.budgetFigure}>
          <div className={s.estLabel}>Together</div>
          <div className={s.budgetBig}>{fmt(b.teamMinutes)}</div>
          <div className={s.estSub}>unlucky: {fmt(b.teamHighMinutes)}</div>
        </div>
        <div className={s.budgetFigure}>
          <div className={s.estLabel}>One person, alone</div>
          <div className={s.budgetMid}>{fmt(b.soloMinutes)}</div>
          <div className={s.estSub}>total work in the game</div>
        </div>
        <div className={s.budgetFigure}>
          <div className={s.estLabel}>Your target</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ width: 110 }}>
              <NumberInput integer min={10} max={100000} value={target} onChange={setTarget} suffix="min" />
            </div>
            {target != null && target !== targetMinutes && (
              <Button size="sm" variant="primary" loading={save.isPending} onClick={() => save.mutate([target])}>
                Save
              </Button>
            )}
          </div>
          <div className={s.estSub}>{fmt(targetMinutes)} for the team</div>
        </div>
      </div>
      <div className={s.budgetBar}>
        <div className={[s.budgetFill, s[tone]].join(' ')} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
        <div className={s.budgetTarget} style={{ left: `${Math.min(100, 100 / Math.max(1, ratio))}%` }} />
      </div>
      {b.warnings.length > 0 && (
        <div className={s.budgetWarnings}>
          {b.warnings.map((w, i) => (
            <div key={i} className={[s.budgetWarning, s[w.tone]].join(' ')}>
              {w.tone === 'bad' ? <CircleAlert /> : w.tone === 'warn' ? <TriangleAlert /> : <Info />}
              <span>{w.stageId ? <Link to={stageLink(w.stageId)}>{w.text}</Link> : w.text}</span>
            </div>
          ))}
        </div>
      )}
      <div>
        <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)}>
          {open ? 'Hide' : 'Show'} the breakdown
        </Button>
      </div>
      {open && (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Stage</th>
                <th>Section</th>
                <th>Estimate</th>
                <th>Based on</th>
                <th>Playtests</th>
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r) => (
                <tr key={r.stage.id}>
                  <td>
                    <Link to={stageLink(r.stage.id)} className={s.cellStage}>
                      <StageIcon type={r.stage.type} size="sm" />
                      <span>{r.stage.title}</span>
                    </Link>
                  </td>
                  <td className={s.nowrap}>{r.phase || '—'}</td>
                  <td className={s.nowrap}>
                    {fmt(r.est.minutes)}
                    {r.est.high != null && <span style={{ color: 'var(--text-3)' }}> – {fmt(r.est.high)}</span>}
                  </td>
                  <td>
                    {r.source === 'gm' ? <Badge tone="accent">yours</Badge> : r.est.rough || r.source === 'default' ? <Badge tone="warning">rough</Badge> : null} {r.est.basis}
                    {r.est.splittable && ' · shareable'}
                    {r.est.everyone && ' · needs everyone'}
                  </td>
                  <td className={s.nowrap}>{r.measured ? `${fmt(r.measured.minutes)} (${r.measured.n})` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </CardSection>
  );
}
