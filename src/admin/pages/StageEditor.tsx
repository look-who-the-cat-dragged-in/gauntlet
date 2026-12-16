import { useQueryClient } from '@tanstack/react-query';
import { Copy, Ellipsis, Eye, MapPinned, NotebookPen, Trash2, Undo2 } from 'lucide-react';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { backend } from '../../lib/backend';
import { fmtAgo } from '../../lib/format';
import { stageModule } from '../../stages/registry';
import { Callout, MarkdownField } from '../../stages/shared/EditorKit';
import type { StageConfig } from '../../stages/types';
import { Badge, Button, CardSection, CenteredSpinner, ConfirmDialog, EmptyState, IconButton, Menu, Stack, Switch, TextArea, useToast } from '../../ui';
import { themeModule } from '../../themes/registry';
import type { Placement } from '../../themes/types';
import { adminApi, describeError, useDashboard, useGmMutation, useStage, useStages, type StageDetail } from '../api';
import { useCampaignId, useSetCampaignId } from '../campaign';
import { placementNeighbours, sectionIndexOf } from '../sections';
import { ActivityFeed, stageLink } from '../components/ActivityFeed';
import { PageHeader, StageIcon } from '../components/bits';
import { ScriptedCard, TeamPlayCard, TeamsPanel } from '../components/StageTeamPlay';
import { openPreview } from '../preview';
import { ADMIN_PATH } from '../../config';
import s from '../admin.module.css';

interface Draft {
  id: string;
  title: string;
  config: StageConfig;
  gmNotes: string;
  /** Where it sits in the puzzle's theme (saved through admin_stage_meta). */
  placement: Placement;
}

const toDraft = (d: StageDetail): Draft => ({
  id: d.id,
  title: d.title,
  config: { public: d.publicConfig ?? {}, secret: d.secretConfig ?? {} },
  gmNotes: d.gmNotes ?? '',
  placement: d.placement ?? {},
});

export function StageEditor() {
  const { id = '' } = useParams();
  const q = useStage(id);
  const dash = useDashboard();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const stages = useStages();
  const currentCampaign = useCampaignId();
  const setCampaign = useSetCampaignId();

  // Opening a stage switches the control panel to its puzzle.
  useEffect(() => {
    if (q.data?.campaignId && currentCampaign !== q.data.campaignId) setCampaign(q.data.campaignId);
  }, [q.data?.campaignId, currentCampaign, setCampaign]);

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
      if (JSON.stringify(draft.placement) !== JSON.stringify(saved?.placement ?? {})) {
        await adminApi.stageMeta(draft.id, { placement: draft.placement });
      }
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
  }, [draft, saved, saving, qc, toast]);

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
  const copyTo = useGmMutation(adminApi.copyStageTo, { success: 'Copied as a draft' });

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
  // The puzzle (and its theme) this stage belongs to.
  const campaign = dash.data?.campaigns.find((c) => c.id === stage.campaignId);
  const theme = themeModule(campaign?.theme);
  const themeConfig = { ...theme.defaultConfig(), ...(campaign?.themeConfig ?? {}) };
  const { PlacementEditor } = theme;
  const section = stages.data?.some((x) => x.id === stage.id) ? sectionIndexOf(stages.data, stage.id) : null;
  const otherPuzzles = (dash.data?.campaigns ?? []).filter((c) => c.id !== stage.campaignId);
  // The rest of the puzzle, so a style can draw this stage's neighbours (the escape room's other objects).
  const neighbours = stages.data?.some((x) => x.id === stage.id) ? placementNeighbours(stages.data, stage.id) : undefined;
  const openStage = async (otherId: string) => {
    if (dirty && !(await save())) return;
    navigate(stageLink(otherId));
  };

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
            {stage.checkpoint && (
              <>
                <span>·</span>Checkpoint
              </>
            )}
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
                ...otherPuzzles.map((c) => ({
                  label: `Copy to “${c.name}”`,
                  icon: <Copy />,
                  onSelect: () => copyTo.mutate([stage.id, c.id]),
                })),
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
            <Editor
              stageId={stage.id}
              value={draft.config}
              onChange={setConfig}
              meta={stage.meta}
              campaign={campaign ? { id: campaign.id, name: campaign.name, theme: campaign.theme, themeConfig, cast: theme.cast?.(themeConfig) ?? [] } : undefined}
            />
          </Suspense>
          {PlacementEditor && campaign && (
            <CardSection
              title="Where it sits"
              icon={<MapPinned />}
              description={`Its place in “${campaign.name}” (${theme.label} style). Players see this, so keep answers out of it.`}
            >
              <Suspense fallback={<CenteredSpinner />}>
                <PlacementEditor
                  config={themeConfig}
                  value={draft.placement}
                  onChange={(placement) => setDraft({ ...draft, placement })}
                  stageTitle={draft.title}
                  section={section}
                  stages={neighbours}
                  onOpenStage={openStage}
                />
              </Suspense>
            </CardSection>
          )}
          <TeamPlayCard stage={stage} config={draft.config} />
          <ScriptedCard stage={stage} />
          <CardSection title="Private notes" icon={<NotebookPen />} description="Only you see these. Handy for the real answer’s backstory or ideas for hints.">
            <TextArea value={draft.gmNotes} onChange={(e) => setDraft({ ...draft, gmNotes: e.target.value })} rows={3} placeholder="e.g. Photos taken Nov 30 — the third one is the decoy." />
          </CardSection>
        </Stack>

        <div className={s.stickySide}>
          <TeamsPanel stage={stage} />
          <CardSection title="Recent activity">
            <ActivityFeed
              events={stage.attemptLog}
              playerName={(pid) => dash.data?.players.find((p) => p.id === pid)?.displayName ?? 'Someone'}
              teamName={(tid) => stage.teams.find((t) => t.teamId === tid)?.name ?? 'A team'}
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
