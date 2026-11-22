import { useQueryClient } from '@tanstack/react-query';
import { Copy, Ellipsis, Eye, NotebookPen, RotateCcw, SkipForward, Trash2, Undo2, Users } from 'lucide-react';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { backend } from '../../lib/backend';
import { fmtAgo, fmtDuration, secondsBetween } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { stageModule } from '../../stages/registry';
import { Callout, MarkdownField } from '../../stages/shared/EditorKit';
import type { StageConfig } from '../../stages/types';
import { Badge, Button, CardSection, CenteredSpinner, ConfirmDialog, EmptyState, IconButton, Menu, Stack, Switch, TextArea, useToast } from '../../ui';
import { adminApi, describeError, useGmMutation, useStage, type StageDetail, type StagePlayerRow } from '../api';
import { ActivityFeed, playerLink, stageLink } from '../components/ActivityFeed';
import { Avatar, PageHeader, StageIcon, LiveFacts } from '../components/bits';
import { openPreview } from '../preview';
import { ADMIN_PATH } from '../../config';
import s from '../admin.module.css';

interface Draft {
  id: string;
  title: string;
  config: StageConfig;
  gmNotes: string;
}

const toDraft = (d: StageDetail): Draft => ({
  id: d.id,
  title: d.title,
  config: { public: d.publicConfig ?? {}, secret: d.secretConfig ?? {} },
  gmNotes: d.gmNotes ?? '',
});

export function StageEditor() {
  const { id = '' } = useParams();
  const q = useStage(id);
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (q.data && saved?.id !== q.data.id) {
      const d = toDraft(q.data);
      setDraft(d);
      setSaved(d);
    }
  }, [q.data, saved?.id]);

  const dirty = useMemo(() => !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);

  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty]);

  const save = useCallback(async () => {
    if (!draft || saving) return;
    setSaving(true);
    try {
      await adminApi.saveStage(draft.id, draft.title, draft.config.public, draft.config.secret, draft.gmNotes);
      setSaved(draft);
      await qc.invalidateQueries({ queryKey: ['gm'] });
      toast({ title: 'Saved', body: 'Players will see the change within about 15 seconds.', tone: 'success' });
      return true;
    } catch (err) {
      toast({ title: 'Couldn’t save', body: describeError(err), tone: 'error' });
      return false;
    } finally {
      setSaving(false);
    }
  }, [draft, saving, qc, toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (dirty) void save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dirty, save]);

  const setEnabled = useGmMutation(adminApi.setEnabled, { success: (r) => (r.enabled ? 'Live — players can reach it now' : 'Switched to draft') });
  const duplicate = useGmMutation(adminApi.duplicate, { success: 'Duplicated as a draft' });

  if (q.error) {
    return (
      <EmptyState
        title="Stage not found"
        body={describeError(q.error)}
        action={
          <Button onClick={() => navigate(`/${ADMIN_PATH}/stages`)}>Back to stages</Button>
        }
      />
    );
  }
  if (!q.data || !draft) return <CenteredSpinner />;

  const stage = q.data;
  const mod = stageModule(stage.type);
  if (!mod) return <EmptyState title={`Unknown stage type “${stage.type}”`} body="This version of the site doesn’t include that puzzle type." />;
  const { Editor } = mod;
  const issues = mod.issues?.(draft.config, stage.meta) ?? [];
  const setConfig = (config: StageConfig) => setDraft((d) => (d ? { ...d, config } : d));

  const preview = async () => {
    if (dirty && !(await save())) return;
    openPreview(stage.id).catch((err) => toast({ title: 'Preview failed', body: describeError(err), tone: 'error' }));
  };

  const remove = async () => {
    const res = await adminApi.deleteStage(stage.id);
    if (res.mediaPaths?.length) await backend().media.remove(res.mediaPaths).catch(() => undefined);
    setSaved(draft);
    await qc.invalidateQueries({ queryKey: ['gm'] });
    toast({ title: `Deleted “${stage.title}”`, tone: 'success' });
    navigate(`/${ADMIN_PATH}/stages`);
  };

  return (
    <>
      <PageHeader
        back={{ to: `/${ADMIN_PATH}/stages`, label: 'Stages' }}
        title={
          <input
            className={s.titleInput}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            aria-label="Stage title"
            maxLength={200}
          />
        }
        description={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <StageIcon type={stage.type} size="sm" />
            {mod.label}
            <span>·</span>
            {stage.number != null ? `Stage ${stage.number}` : 'Draft'}
            <span>·</span>
            Updated {fmtAgo(stage.updatedAt)}
          </span>
        }
        actions={
          <>
            <Badge tone={stage.enabled ? 'success' : 'neutral'} dot>
              {stage.enabled ? 'Live' : 'Draft'}
            </Badge>
            <Switch checked={stage.enabled} onCheckedChange={(v) => setEnabled.mutate([stage.id, v])} aria-label="Live" />
            <Button icon={<Eye />} onClick={preview}>
              Preview
            </Button>
            <Menu
              trigger={<IconButton label="More" icon={<Ellipsis />} variant="secondary" />}
              items={[
                {
                  label: 'Duplicate',
                  icon: <Copy />,
                  onSelect: () => duplicate.mutate([stage.id], { onSuccess: (r) => navigate(stageLink(r.id)) }),
                },
                { separator: true },
                { label: 'Delete…', icon: <Trash2 />, danger: true, onSelect: () => setConfirmDelete(true) },
              ]}
            />
          </>
        }
      />

      {issues.length > 0 && (
        <div className={s.issues}>
          <Callout tone="warn">
            <strong>Not solvable yet.</strong> {issues.join(' ')}
          </Callout>
        </div>
      )}

      <div className={s.split}>
        <Stack>
          {mod.hasBody && (
            <CardSection title="Instructions" description="Shown under the title. Leave it blank if the puzzle speaks for itself.">
              <MarkdownField
                label="Text"
                value={draft.config.public?.body ?? ''}
                onChange={(body) => setConfig({ ...draft.config, public: { ...draft.config.public, body } })}
                tokens
                rows={4}
              />
            </CardSection>
          )}
          <Suspense fallback={<CenteredSpinner />}>
            <Editor stageId={stage.id} value={draft.config} onChange={setConfig} meta={stage.meta} />
          </Suspense>
          <CardSection title="Private notes" icon={<NotebookPen />} description="Only you see these. Handy for the real answer’s backstory or ideas for hints.">
            <TextArea value={draft.gmNotes} onChange={(e) => setDraft({ ...draft, gmNotes: e.target.value })} rows={3} placeholder="e.g. Photos taken Nov 30 — the third one is the decoy." />
          </CardSection>
        </Stack>

        <div className={s.stickySide}>
          <PlayersPanel stage={stage} />
          <CardSection title="Recent activity">
            <ActivityFeed
              events={stage.attemptLog}
              playerName={(pid) => stage.players.find((p) => p.playerId === pid)?.displayName ?? 'Someone'}
              stageTitle={() => 'this stage'}
              limit={25}
            />
          </CardSection>
        </div>
      </div>

      {dirty && (
        <div className={s.saveBar} role="region" aria-label="Unsaved changes">
          <span>Unsaved changes</span>
          <Button variant="ghost" size="sm" icon={<Undo2 />} onClick={() => setDraft(saved)} style={{ color: 'inherit' }}>
            Discard
          </Button>
          <Button variant="primary" size="sm" loading={saving} onClick={save}>
            Save<kbd>⌘S</kbd>
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete “${stage.title}” forever?`}
        body="This permanently removes the stage, its photos, its answers and every player’s progress on it. It can’t be undone. (To hide it instead, switch it to draft.)"
        confirmLabel="Delete forever"
        onConfirm={remove}
      />
    </>
  );
}

function PlayersPanel({ stage }: { stage: StageDetail }) {
  const now = useNow(1000);
  const setSolved = useGmMutation(adminApi.setSolved, { success: 'Updated' });
  const reset = useGmMutation(adminApi.resetStageProgress, { success: 'Stage reset for that player' });

  return (
    <CardSection title="Players" icon={<Users />} description="Where everyone stands on this stage.">
      {stage.players.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-3)' }}>No players yet.</p>
      ) : (
        <div className={s.rowList}>
          {stage.players.map((p) => (
            <PlayerRow key={p.playerId} p={p} stage={stage} now={now} onSolved={(v) => setSolved.mutate([p.playerId, stage.id, v])} onReset={() => reset.mutate([p.playerId, stage.id])} />
          ))}
        </div>
      )}
    </CardSection>
  );
}

function PlayerRow({ p, stage, now, onSolved, onReset }: { p: StagePlayerRow; stage: StageDetail; now: number; onSolved: (v: boolean) => void; onReset: () => void }) {
  const status = p.solvedAt
    ? `Solved in ${fmtDuration(secondsBetween(p.firstSeenAt, p.solvedAt))}${p.solvedBy === 'gm' ? ' (skipped)' : ''}`
    : p.isCurrent && p.firstSeenAt
      ? `On it for ${fmtDuration(secondsBetween(p.firstSeenAt, now), { precise: true })}`
      : p.firstSeenAt
        ? 'Seen, not solved'
        : 'Not reached';
  return (
    <div className={s.rowItem}>
      <Avatar name={p.displayName} size="sm" />
      <div className={s.rowText}>
        <div className={s.rowTitle}>
          <Link to={playerLink(p.playerId)} style={{ color: 'inherit', textDecoration: 'none' }}>
            {p.displayName}
          </Link>
          {p.isCurrent && <Badge tone="accent">Here now</Badge>}
        </div>
        <div className={s.rowSub}>
          {status}
          {p.attempts > 0 && ` · ${p.attempts.toLocaleString('en-US')} tries`}
          {p.activeSeconds > 0 && ` · ${fmtDuration(p.activeSeconds)} active`}
        </div>
        <LiveFacts type={stage.type} live={p.live} now={now} />
      </div>
      <Menu
        trigger={<IconButton label="Player actions" icon={<Ellipsis />} size="sm" tooltip={false} />}
        items={[
          p.solvedAt
            ? { label: 'Mark unsolved', icon: <Undo2 />, onSelect: () => onSolved(false) }
            : { label: 'Skip — mark solved', icon: <SkipForward />, onSelect: () => onSolved(true) },
          { label: 'Reset their progress here', icon: <RotateCcw />, onSelect: onReset, disabled: !p.firstSeenAt },
        ]}
      />
    </div>
  );
}
