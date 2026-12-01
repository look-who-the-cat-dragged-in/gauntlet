import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Copy, Ellipsis, Eye, Flag, GripVertical, ListOrdered, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { backend } from '../../lib/backend';
import { stageModule } from '../../stages/registry';
import { Button, Card, CenteredSpinner, ConfirmDialog, EmptyState, IconButton, Menu, Switch, Tip, useToast } from '../../ui';
import { adminApi, describeError, keys, useDashboard, useGmMutation, useStages, type StageListItem } from '../api';
import { stageLink } from '../components/ActivityFeed';
import { AddStageDialog } from '../components/AddStageDialog';
import { fmtDuration } from '../../lib/format';
import { phasesOf, resolveEstimate } from '../budget';
import { Avatar, PageHeader, StageIcon } from '../components/bits';
import { BudgetPanel } from '../components/BudgetPanel';
import { openPreview } from '../preview';
import { themeModule } from '../../themes/registry';
import { sectionIndexOf } from '../sections';
import s from '../admin.module.css';

export function Stages() {
  const stages = useStages();
  const dash = useDashboard();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [order, setOrder] = useState<StageListItem[] | null>(null);
  const [adding, setAdding] = useState(params.get('add') === '1');
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'enable'; stage: StageListItem; issues?: string[] } | null>(null);

  useEffect(() => {
    if (stages.data) setOrder(stages.data);
  }, [stages.data]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const players = dash.data?.players ?? [];
  const teams = dash.data?.teams ?? [];
  const campaign = dash.data?.campaign;
  const mode = campaign?.playMode ?? 'board';
  const theme = themeModule(campaign?.theme);
  // Only this puzzle's teams can be affected by reordering its stages.
  const puzzleTeams = teams.filter((t) => t.campaignId === campaign?.id);
  const name = (id: string) => players.find((p) => p.id === id)?.displayName ?? '';

  /** After a structural change, tell the GM which teams' boards changed. */
  const reportMoves = async (before: Map<string, string>) => {
    const cid = campaign?.id ?? null;
    const fresh = await qc.fetchQuery({ queryKey: keys.dashboard(cid), queryFn: () => adminApi.dashboard(cid) });
    for (const t of fresh.teams.filter((x) => x.campaignId === fresh.campaign.id)) {
      const was = before.get(t.id);
      const now = [...t.availableIds].sort().join(',');
      if (was !== undefined && was !== now && t.unlockedAt) {
        const titles = t.availableIds.map((id) => fresh.stages.find((x) => x.id === id)?.title).filter(Boolean);
        toast({ title: `${t.name}’s board changed`, body: titles.length ? `Open now: ${titles.join(', ')}` : 'Nothing left open — they’re on the finish screen.', tone: 'info' });
      }
    }
  };
  const snapshot = () => new Map(puzzleTeams.map((t) => [t.id, [...t.availableIds].sort().join(',')]));

  const persistOrder = async (next: StageListItem[]) => {
    const before = snapshot();
    setOrder(next);
    try {
      await adminApi.reorder(next.map((x) => x.id), campaign?.id ?? null);
      await qc.invalidateQueries({ queryKey: ['gm'] });
      await reportMoves(before);
    } catch (err) {
      toast({ title: 'Couldn’t reorder', body: describeError(err), tone: 'error' });
      setOrder(stages.data ?? null);
    }
  };

  const onDragEnd = (e: DragEndEvent) => {
    if (!order || !e.over || e.active.id === e.over.id) return;
    const from = order.findIndex((x) => x.id === e.active.id);
    const to = order.findIndex((x) => x.id === e.over!.id);
    void persistOrder(arrayMove(order, from, to));
  };

  const toggle = useGmMutation(adminApi.setEnabled);
  const duplicate = useGmMutation(adminApi.duplicate, { success: 'Duplicated as a draft' });

  const setLive = async (st: StageListItem, enabled: boolean) => {
    const before = snapshot();
    await toggle.mutateAsync([st.id, enabled]);
    await reportMoves(before);
  };

  const requestToggle = (st: StageListItem, enabled: boolean) => {
    const mod = stageModule(st.type);
    const issues = enabled ? (mod?.issues?.({ public: st.publicConfig, secret: st.secretConfig }, st.meta) ?? []) : [];
    if (issues.length) setConfirm({ kind: 'enable', stage: st, issues });
    else void setLive(st, enabled);
  };

  const remove = async (st: StageListItem) => {
    const before = snapshot();
    const res = await adminApi.deleteStage(st.id);
    if (res.mediaPaths?.length) await backend().media.remove(res.mediaPaths).catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ['gm'] });
    toast({ title: `Deleted “${st.title}”`, tone: 'success' });
    await reportMoves(before);
  };

  const liveCount = useMemo(() => order?.filter((x) => x.enabled).length ?? 0, [order]);

  if (!order) return <CenteredSpinner />;

  return (
    <>
      <PageHeader
        title="Stages"
        description={
          mode === 'board'
            ? 'Drag to reorder. Teams see every live stage in their current section at once; a checkpoint starts a new section. Safe to change mid-game.'
            : 'Drag to reorder. Path mode: players always land on the first live stage they haven’t solved.'
        }
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setAdding(true)}>
            Add stage
          </Button>
        }
      />

      {order.length > 0 && dash.data && (
        <div style={{ marginBottom: 18 }}>
          <BudgetPanel stages={order} mode={mode} targetMinutes={dash.data.campaign.targetMinutes} campaignId={dash.data.campaign.id} />
        </div>
      )}

      {order.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ListOrdered />}
            title="No stages yet"
            body="Each stage is one puzzle (or an interlude). New stages start as drafts, so nobody sees them until you flip them live."
            action={
              <Button variant="primary" icon={<Plus />} onClick={() => setAdding(true)}>
                Add your first stage
              </Button>
            }
          />
        </Card>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={order.map((x) => x.id)} strategy={verticalListSortingStrategy}>
            <div className={s.stageList}>
              {order.map((st, i) => (
                <StageRow
                  key={st.id}
                  stage={st}
                  index={i}
                  count={order.length}
                  section={mode === 'board' && st.enabled && st.checkpoint ? sectionOf(order, st.id) : null}
                  where={campaign && theme.describePlacement ? safe(() => theme.describePlacement!({ ...theme.defaultConfig(), ...campaign.themeConfig }, st.placement ?? {}, sectionIndexOf(order, st.id))) ?? null : null}
                  playersHere={st.viewers.map(name).filter(Boolean)}
                  onToggle={(v) => requestToggle(st, v)}
                  onMove={(d) => void persistOrder(arrayMove(order, i, i + d))}
                  onDuplicate={() => duplicate.mutate([st.id])}
                  onDelete={() => setConfirm({ kind: 'delete', stage: st })}
                  onPreview={() => openPreview(st.id).catch((err) => toast({ title: 'Preview failed', body: describeError(err), tone: 'error' }))}
                  onEdit={() => navigate(stageLink(st.id))}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {order.length > 0 && (
        <p style={{ marginTop: 14, fontSize: 13, color: 'var(--text-3)' }}>
          {liveCount} live · {order.length - liveCount} draft{order.length - liveCount === 1 ? '' : 's'}. Drafts are invisible to players — preview them any time.
        </p>
      )}

      <AddStageDialog
        open={adding}
        onOpenChange={(o) => {
          setAdding(o);
          if (!o && params.get('add')) setParams({}, { replace: true });
        }}
        onCreated={(id) => navigate(stageLink(id))}
        campaignId={campaign?.id ?? null}
      />

      <ConfirmDialog
        open={confirm?.kind === 'delete'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Delete “${confirm?.stage.title}” forever?`}
        body="This permanently removes the stage, its photos, its answers and every player’s progress on it. It can’t be undone. (To hide it instead, switch it to draft.)"
        confirmLabel="Delete forever"
        onConfirm={() => confirm && remove(confirm.stage)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'enable'}
        onOpenChange={(o) => !o && setConfirm(null)}
        tone="neutral"
        title="Go live with problems?"
        body={
          <>
            “{confirm?.stage.title}” might not be solvable yet: {confirm?.issues?.join(' ')}
          </>
        }
        confirmLabel="Go live anyway"
        onConfirm={() => confirm && setLive(confirm.stage, true)}
      />
    </>
  );
}

/** Section number a checkpoint starts (live stages only, like the server's stage_plan). */
function sectionOf(order: StageListItem[], id: string): number {
  return phasesOf(order, 'board').get(id) ?? 1;
}

function StageRow({
  stage,
  index,
  count,
  section,
  where,
  playersHere,
  onToggle,
  onMove,
  onDuplicate,
  onDelete,
  onPreview,
  onEdit,
}: {
  stage: StageListItem;
  index: number;
  count: number;
  /** Set on checkpoints: the section this stage starts. */
  section: number | null;
  /** Where it sits in the puzzle's theme ("Asked by Doris"). */
  where?: string | null;
  playersHere: string[];
  onToggle: (v: boolean) => void;
  onMove: (d: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onPreview: () => void;
  onEdit: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: stage.id });
  const mod = stageModule(stage.type);
  const config = { public: stage.publicConfig, secret: stage.secretConfig };
  const summary = mod ? safe(() => mod.summarize(config, stage.meta)) : `Unknown type “${stage.type}”`;
  const issues = mod?.issues ? (safe(() => mod.issues!(config, stage.meta)) ?? []) : [];
  const est = safe(() => resolveEstimate(stage));

  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}>
      {section != null && (
        <div className={s.divider}>
          <Flag size={12} /> Section {section}
          {section > 1 ? ' · opens when everything above is solved' : ' · open from the start'}
        </div>
      )}
      <div className={[s.stageRow, !stage.enabled && s.draft, isDragging && s.dragging].filter(Boolean).join(' ')}>
      <button className={s.handle} {...attributes} {...listeners} aria-label={`Reorder ${stage.title}`}>
        <GripVertical />
      </button>
      <span className={s.hideSm}>
        <StageIcon type={stage.type} />
      </span>
      <Link to={stageLink(stage.id)} className={s.stageMain}>
        <div className={s.stageTitleRow}>
          <span className={s.stageNum}>{stage.number != null ? String(stage.number).padStart(2, '0') : 'DRAFT'}</span>
          <span className={s.stageTitle}>{stage.title}</span>
          {issues.length > 0 && (
            <Tip content={issues.join(' ')}>
              <TriangleAlert size={15} color="var(--warning)" style={{ flex: 'none' }} />
            </Tip>
          )}
        </div>
        <div className={s.stageSummary}>
          {mod?.label ?? stage.type} · {summary}
          {est && est.source !== 'default' && (
            <span className={s.estChip} title={est.est.basis}>
              ~{fmtDuration(est.est.minutes * 60)}
              {est.source === 'gm' ? ' (yours)' : ''}
            </span>
          )}
        </div>
        {where && <div className={s.placementLine}>{where}</div>}
      </Link>
      <div className={`${s.stageStats} ${s.hideSm}`}>
        {playersHere.length > 0 && (
          <Tip content={`On this stage now: ${playersHere.join(', ')}`}>
            <span className={s.avatarStack}>
              {playersHere.slice(0, 3).map((n) => (
                <Avatar key={n} name={n} size="sm" />
              ))}
            </span>
          </Tip>
        )}
        {stage.solves > 0 && <span>{stage.solves} solved</span>}
      </div>
      <div className={s.stageControls}>
        <span className={[s.liveLabel, stage.enabled && s.on, s.hideSm].filter(Boolean).join(' ')}>{stage.enabled ? 'Live' : 'Draft'}</span>
        <Switch checked={stage.enabled} onCheckedChange={onToggle} aria-label={stage.enabled ? 'Switch to draft' : 'Make live'} />
        <Menu
          trigger={<IconButton label="More" icon={<Ellipsis />} tooltip={false} />}
          items={[
            { label: 'Edit', icon: <Pencil />, onSelect: onEdit },
            { label: 'Preview as player', icon: <Eye />, onSelect: onPreview },
            { label: 'Duplicate', icon: <Copy />, onSelect: onDuplicate },
            { separator: true },
            { label: 'Move up', icon: <ArrowUp />, onSelect: () => onMove(-1), disabled: index === 0 },
            { label: 'Move down', icon: <ArrowDown />, onSelect: () => onMove(1), disabled: index === count - 1 },
            { separator: true },
            { label: 'Delete…', icon: <Trash2 />, onSelect: onDelete, danger: true },
          ]}
        />
      </div>
      </div>
    </div>
  );
}

function safe<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}
