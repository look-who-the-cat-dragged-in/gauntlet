import { Ellipsis, Gauge, MessageSquareQuote, Plus, RotateCcw, Save, SkipForward, Trash2, Undo2, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { fmtDuration, secondsBetween } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { stageModule } from '../../stages/registry';
import { Callout } from '../../stages/shared/EditorKit';
import type { StageConfig } from '../../stages/types';
import { Badge, Button, CardSection, IconButton, Menu, NumberInput, Row, Select, Stack, Switch, TextArea } from '../../ui';
import {
  adminApi,
  useDashboard,
  useGmMutation,
  type MessageKind,
  type ScriptedMessage,
  type ScriptTarget,
  type ScriptTrigger,
  type StageDetail,
  type StageTeamRow,
} from '../api';
import { measuredMinutes, resolveEstimate } from '../budget';
import { teamLink } from '../pages/Teams';
import { LiveFacts } from './bits';
import s from '../admin.module.css';

/* ---------- Team play: checkpoint + time estimate ---------- */

export function TeamPlayCard({ stage, config }: { stage: StageDetail; config: StageConfig }) {
  const dash = useDashboard();
  const meta = useGmMutation(adminApi.stageMeta);
  const [mins, setMins] = useState<number | null>(stage.estMinutes);
  useEffect(() => setMins(stage.estMinutes), [stage.estMinutes]);
  const mode = dash.data?.campaign.playMode ?? 'board';

  // The built-in estimate, from the config being edited (unsaved changes included).
  const auto = resolveEstimate({ type: stage.type, publicConfig: config.public, secretConfig: config.secret, meta: stage.meta, estMinutes: null });
  const samples = stage.teams
    .filter((t) => t.solvedAt && t.solvedBy === 'player')
    .map((t) => ({ teamId: t.teamId, isTest: t.isTest, seconds: secondsBetween(t.firstOpenedAt ?? t.unlockedAt, t.solvedAt) ?? 0, activeSeconds: t.activeSeconds }));
  const measured = measuredMinutes(samples);
  const mod = stageModule(stage.type);

  return (
    <CardSection title="Team play" icon={<Users />} description="How this stage fits on the board, and how long it should take.">
      <Stack gap={16}>
        {mode === 'board' ? (
          <Switch
            checked={stage.checkpoint}
            onCheckedChange={(checkpoint) => meta.mutate([stage.id, { checkpoint }])}
            label="Checkpoint — start a new section here"
            hint="Nothing from this stage down opens until everything above it is solved. Use it to save something (like the In sync finale) for last, or to drop in a halfway taunt."
          />
        ) : (
          <Callout>Path mode: stages come one at a time, so checkpoints don’t apply. Switch to board mode in Settings to let the team split up.</Callout>
        )}
        {mod?.coop && (
          <Callout>
            <b>Together:</b> {mod.coop}
          </Callout>
        )}
        <Row>
          <div className={s.estBox}>
            <div className={s.estLabel}>
              <Gauge size={13} /> Built-in estimate
            </div>
            <div className={s.estValue}>
              {auto.source === 'default' ? '—' : fmtDuration(auto.est.minutes * 60)}
              {auto.est.high != null && auto.source !== 'default' && <small> · unlucky {fmtDuration(auto.est.high * 60)}</small>}
            </div>
            <div className={s.estSub}>
              {auto.est.basis}
              {auto.est.splittable ? ' · faster with two' : ''}
              {auto.est.everyone ? ' · needs everyone' : ''}
            </div>
          </div>
          <div className={s.estBox}>
            <div className={s.estLabel}>Playtests</div>
            <div className={s.estValue}>{measured ? fmtDuration(measured.minutes * 60) : '—'}</div>
            <div className={s.estSub}>{measured ? `median of ${measured.n} solve${measured.n === 1 ? '' : 's'} (person-time)` : 'no solves yet'}</div>
            {measured && (
              <Button size="sm" variant="ghost" onClick={() => meta.mutate([stage.id, { estMinutes: Math.round(measured.minutes * 10) / 10 }])}>
                Use this
              </Button>
            )}
          </div>
        </Row>
        <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
          <div style={{ width: 180 }}>
            <NumberInput min={0} max={100000} value={mins} onChange={setMins} suffix="min" placeholder="Use built-in" />
          </div>
          <Button icon={<Save />} disabled={mins === stage.estMinutes} loading={meta.isPending} onClick={() => meta.mutate([stage.id, { estMinutes: mins }])}>
            Save estimate
          </Button>
          {stage.estMinutes != null && (
            <Button variant="ghost" onClick={() => meta.mutate([stage.id, { estMinutes: null }])}>
              Clear
            </Button>
          )}
        </div>
        <span style={{ fontSize: 12.5, color: 'var(--text-3)' }}>Your own estimate (one person, typical) overrides the built-in one in the Stages time budget.</span>
      </Stack>
    </CardSection>
  );
}

/* ---------- Scripted messages ---------- */

const TRIGGERS: { value: ScriptTrigger; label: string }[] = [
  { value: 'open', label: 'opens this stage' },
  { value: 'minutes', label: 'has had it open for… minutes' },
  { value: 'attempts', label: 'pushes the team’s tries up to…' },
  { value: 'solved', label: 'solves it' },
];

export function ScriptedCard({ stage }: { stage: StageDetail }) {
  const dash = useDashboard();
  const add = useGmMutation(adminApi.saveScripted, { success: 'Added — write the message and save it' });
  // Only people playing this stage's puzzle can trigger its messages.
  const teams = (dash.data?.teams ?? []).filter((t) => t.campaignId === stage.campaignId);
  const players = (dash.data?.players ?? []).filter((p) => teams.some((t) => t.id === p.teamId));
  return (
    <CardSection
      title="Scripted taunts & hints"
      icon={<MessageSquareQuote />}
      description="Written ahead of time, sent automatically. Each fires once per person (or once per team) when its moment comes."
      actions={
        <Button size="sm" icon={<Plus />} loading={add.isPending} onClick={() => add.mutate([null, stage.id, { trigger: 'minutes', threshold: 10, kind: 'taunt', target: 'trigger', body: '' }])}>
          Add
        </Button>
      }
    >
      {stage.scripted.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-3)' }}>
          None yet. Try “when someone has had it open for 10 minutes, send them: <i>{'{player}, {teammate} is starting to worry about you.'}</i>”
        </p>
      ) : (
        <Stack gap={12}>
          {stage.scripted.map((m) => (
            <ScriptedRow key={m.id} m={m} players={players.map((p) => ({ id: p.id, label: `${p.displayName}${teams.find((t) => t.id === p.teamId)?.isTest ? ' (playtest)' : ''}` }))} />
          ))}
        </Stack>
      )}
    </CardSection>
  );
}

function ScriptedRow({ m, players }: { m: ScriptedMessage; players: { id: string; label: string }[] }) {
  const [draft, setDraft] = useState(m);
  useEffect(() => setDraft(m), [m]);
  const save = useGmMutation(adminApi.saveScripted, { success: 'Saved' });
  const del = useGmMutation(adminApi.deleteScripted, { success: 'Deleted' });
  const rearm = useGmMutation(adminApi.rearmScripted, { success: 'It can fire again' });
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(m), [draft, m]);
  const set = (patch: Partial<ScriptedMessage>) => setDraft((d) => ({ ...d, ...patch }));
  const needsN = draft.trigger === 'minutes' || draft.trigger === 'attempts';

  return (
    <div className={[s.scripted, !draft.enabled && s.scriptedOff].filter(Boolean).join(' ')}>
      <div className={s.scriptedLine}>
        <span>When</span>
        <Select value={draft.target === 'player' ? 'player' : 'someone'} onChange={(e) => set({ target: e.target.value === 'player' ? 'player' : draft.target === 'player' ? 'trigger' : draft.target, targetPlayerId: e.target.value === 'player' ? draft.targetPlayerId ?? players[0]?.id ?? null : null })} style={{ width: 'auto' }}>
          <option value="someone">someone</option>
          <option value="player">a specific player</option>
        </Select>
        {draft.target === 'player' && (
          <Select value={draft.targetPlayerId ?? ''} onChange={(e) => set({ targetPlayerId: e.target.value })} style={{ width: 'auto' }}>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        )}
        <Select value={draft.trigger} onChange={(e) => set({ trigger: e.target.value as ScriptTrigger, threshold: e.target.value === 'attempts' ? Math.max(1, draft.threshold || 10) : draft.threshold })} style={{ width: 'auto' }}>
          {TRIGGERS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
        {needsN && (
          <div style={{ width: 96 }}>
            <NumberInput integer min={draft.trigger === 'attempts' ? 1 : 0} max={100000} value={draft.threshold} onChange={(v) => set({ threshold: v ?? 0 })} />
          </div>
        )}
      </div>
      <div className={s.scriptedLine}>
        <span>send</span>
        <Select value={draft.kind} onChange={(e) => set({ kind: e.target.value as MessageKind })} style={{ width: 'auto' }}>
          <option value="taunt">a taunt</option>
          <option value="hint">a hint (pinned here)</option>
          <option value="note">a note</option>
        </Select>
        <span>to</span>
        {draft.target === 'player' ? (
          <b>them</b>
        ) : (
          <Select value={draft.target} onChange={(e) => set({ target: e.target.value as ScriptTarget })} style={{ width: 'auto' }}>
            <option value="trigger">them</option>
            <option value="team">the whole team</option>
          </Select>
        )}
      </div>
      <TextArea rows={2} value={draft.body} onChange={(e) => set({ body: e.target.value })} placeholder="{who} has been on this for {minutes} minutes. {teammate} has noticed." />
      <div className={s.scriptedFoot}>
        <span className={s.tokenHint}>
          <code>{'{player}'}</code> reader · <code>{'{who}'}</code> who set it off · <code>{'{teammate}'}</code> · <code>{'{minutes}'}</code> · <code>{'{tries}'}</code>
        </span>
        <span style={{ flex: 1 }} />
        {m.sentCount > 0 && <Badge>sent {m.sentCount}×</Badge>}
        <Switch checked={draft.enabled} onCheckedChange={(enabled) => set({ enabled })} aria-label="Enabled" />
        <Menu
          trigger={<IconButton size="sm" label="More" icon={<Ellipsis />} tooltip={false} />}
          items={[
            { label: 'Let it fire again', icon: <RotateCcw />, onSelect: () => rearm.mutate([m.id]), disabled: !m.sentCount },
            { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => del.mutate([m.id]) },
          ]}
        />
        <Button size="sm" variant="primary" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate([m.id, m.stageId, draft])}>
          Save
        </Button>
      </div>
    </div>
  );
}

/* ---------- Where every team stands on this stage ---------- */

export function TeamsPanel({ stage }: { stage: StageDetail }) {
  const now = useNow(1000);
  const dash = useDashboard();
  const setSolved = useGmMutation(adminApi.setSolved, { success: 'Updated' });
  const reset = useGmMutation(adminApi.resetStageProgress, { success: 'Stage reset for that team' });
  const name = (id: string | null) => dash.data?.players.find((p) => p.id === id)?.displayName ?? 'Someone';

  return (
    <CardSection title="Teams" icon={<Users />} description="Where every team stands on this stage.">
      {stage.teams.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-3)' }}>No teams yet.</p>
      ) : (
        <div className={s.rowList}>
          {stage.teams.map((t) => (
            <TeamRow key={t.teamId} t={t} stage={stage} now={now} name={name} onSolved={(v) => setSolved.mutate([t.teamId, stage.id, v])} onReset={() => reset.mutate([t.teamId, stage.id])} />
          ))}
        </div>
      )}
    </CardSection>
  );
}

function TeamRow({ t, stage, now, name, onSolved, onReset }: { t: StageTeamRow; stage: StageDetail; now: number; name: (id: string | null) => string; onSolved: (v: boolean) => void; onReset: () => void }) {
  const status = t.solvedAt
    ? `Solved${t.solvedBy === 'gm' ? ' (skipped)' : ` by ${name(t.solvedByPlayer)}`} in ${fmtDuration(secondsBetween(t.firstOpenedAt ?? t.unlockedAt, t.solvedAt))}`
    : t.available && t.firstOpenedAt
      ? `Open for ${fmtDuration(secondsBetween(t.firstOpenedAt, now), { precise: true })}`
      : t.available
        ? 'Open, not started'
        : t.unlockedAt
          ? 'Seen, not solved'
          : 'Not reached';
  return (
    <div className={s.rowItem}>
      <div className={s.rowText}>
        <div className={s.rowTitle}>
          <Link to={teamLink(t.teamId)} style={{ color: 'inherit', textDecoration: 'none' }}>
            {t.name}
          </Link>
          {t.isTest && <Badge tone="info">Playtest</Badge>}
          {t.viewers.length > 0 && <Badge tone="accent">{t.viewers.map(name).join(' & ')} on it now</Badge>}
        </div>
        <div className={s.rowSub}>
          {status}
          {t.attempts > 0 && ` · ${t.attempts.toLocaleString('en-US')} tries`}
          {t.activeSeconds > 0 && ` · ${fmtDuration(t.activeSeconds)} person-time`}
        </div>
        <LiveFacts type={stage.type} live={t.live} now={now} names={name} />
      </div>
      <Menu
        trigger={<IconButton label="Team actions" icon={<Ellipsis />} size="sm" tooltip={false} />}
        items={[
          t.solvedAt
            ? { label: 'Mark unsolved', icon: <Undo2 />, onSelect: () => onSolved(false) }
            : { label: 'Skip — mark solved', icon: <SkipForward />, onSelect: () => onSolved(true) },
          { label: 'Reset their progress here', icon: <RotateCcw />, onSelect: onReset, disabled: !t.unlockedAt },
        ]}
      />
    </div>
  );
}
