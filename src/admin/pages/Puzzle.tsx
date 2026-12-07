import { Archive, ArchiveRestore, ExternalLink, MapPin, RotateCcw, Trash2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { backend } from '../../lib/backend';
import { parseLatLng } from '../../lib/geo';
import { Callout, ImageListEditor, MarkdownField } from '../../stages/shared/EditorKit';
import { offeredThemes, themeModule } from '../../themes/registry';
import type { ThemeModule } from '../../themes/types';
import { Badge, Button, CardSection, CenteredSpinner, ConfirmDialog, EmptyState, Field, Input, NumberInput, Row, Segmented, Select, Stack, Switch, TextArea } from '../../ui';
import { adminApi, describeError, useDashboard, useGmMutation, type Campaign } from '../api';
import { useCampaignId, useSetCampaignId } from '../campaign';
import { PageHeader } from '../components/bits';
import { describeRequirements, requirementsPatch } from '../puzzles';
import s from '../admin.module.css';

// The map library is big; load it only when this page is open.
const FinaleMap = lazy(() => import('../components/FinaleMap'));

/** The fields of a puzzle this page edits (and compares to spot unsaved changes). */
const FIELDS: (keyof Campaign)[] = [
  'name',
  'title',
  'tagline',
  'theme',
  'themeConfig',
  'playMode',
  'showStageNumbers',
  'showStageTotal',
  'waitingNote',
  'completeTitle',
  'completeBody',
  'completeImage',
  'finaleLat',
  'finaleLng',
  'finaleLabel',
  'finaleNote',
  'finaleMapLink',
  'targetMinutes',
  'gmNotes',
];

/**
 * One puzzle's settings: what its players see (title, style, finish screen),
 * how it's played, and where its prize is hidden. Every puzzle has its own.
 */
export function PuzzleSettingsPage() {
  const { id = '' } = useParams();
  const dash = useDashboard();
  const navigate = useNavigate();
  const current = useCampaignId();
  const setCurrent = useSetCampaignId();
  const saved = dash.data?.campaigns.find((c) => c.id === id);
  const [draft, setDraft] = useState<Campaign | null>(null);
  const [confirm, setConfirm] = useState<'reset' | 'delete' | null>(null);
  const save = useGmMutation(adminApi.saveCampaign, { success: 'Puzzle saved' });
  const archive = useGmMutation((cid: string, archived: boolean) => adminApi.saveCampaign(cid, { archived }), {
    success: (c) => (c.archived ? `“${c.name}” archived — find it in Library → Previous puzzles` : `“${c.name}” restored`),
  });
  const reset = useGmMutation(adminApi.resetCampaign, { success: 'This puzzle’s teams are back at the start' });

  // Editing a puzzle makes it the one the rest of the control panel shows.
  useEffect(() => {
    if (id && current !== id) setCurrent(id);
  }, [id, current, setCurrent]);
  useEffect(() => {
    if (saved && draft?.id !== saved.id) setDraft(saved);
  }, [saved, draft?.id]);

  const dirty = useMemo(() => !!draft && !!saved && FIELDS.some((k) => JSON.stringify(draft[k]) !== JSON.stringify(saved[k])), [draft, saved]);

  if (dash.data && !saved)
    return <EmptyState title="Puzzle not found" body="It may have been deleted." action={<Button onClick={() => navigate(`/${ADMIN_PATH}/puzzles`)}>All puzzles</Button>} />;
  if (!draft || !saved) return <CenteredSpinner />;
  const set = (patch: Partial<Campaign>) => setDraft({ ...draft, ...patch });
  const theme = themeModule(draft.theme);
  const { ConfigEditor } = theme;
  const required = theme.requires ?? {};
  // The styles on offer, plus the current one even if it has since been retired.
  const styleChoices = offeredThemes().some((t) => t.id === theme.id) ? offeredThemes() : [theme, ...offeredThemes()];
  const pickStyle = (t: ThemeModule) =>
    set({
      theme: t.id,
      // First time on a style: start from its default config.
      themeConfig: draft.theme === t.id ? draft.themeConfig : saved.theme === t.id ? saved.themeConfig : t.defaultConfig(),
      ...requirementsPatch(t),
    });
  const archiveNow = (archived: boolean) =>
    archive.mutate([saved.id, archived], {
      onSuccess: (c) => {
        setDraft(c);
        if (c.archived) {
          setCurrent(null);
          navigate(`/${ADMIN_PATH}/puzzles`);
        }
      },
    });

  const remove = async () => {
    try {
      const r = await adminApi.deleteCampaign(saved.id);
      if (r.mediaPaths?.length) await backend().media.remove(r.mediaPaths).catch(() => undefined);
      setCurrent(null);
      navigate(`/${ADMIN_PATH}/puzzles`);
    } catch (err) {
      throw new Error(describeError(err));
    }
  };

  return (
    <>
      <PageHeader
        back={{ to: `/${ADMIN_PATH}/puzzles`, label: 'Puzzles' }}
        title={draft.name || 'Puzzle'}
        description={`${saved.teamCount} team${saved.teamCount === 1 ? '' : 's'} · ${saved.liveCount} live of ${saved.stageCount} stage${saved.stageCount === 1 ? '' : 's'}`}
        actions={<Badge tone="neutral">{theme.label}</Badge>}
      />
      <Stack gap={20}>
        {saved.archived && (
          <Callout tone="warn">
            This puzzle is archived: it’s hidden from the puzzle list and switcher. Its teams can still sign in.{' '}
            <Button size="sm" icon={<ArchiveRestore />} onClick={() => archiveNow(false)} loading={archive.isPending}>
              Restore
            </Button>
          </Callout>
        )}
        <CardSection title="Names">
          <Stack>
            <Row>
              <Field label="Puzzle name" hint="Only you see this — it’s how the control panel tells puzzles apart.">
                <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Team A" />
              </Field>
              <Field label="Title players see" hint="In the header and the browser tab once they’re signed in.">
                <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} />
              </Field>
            </Row>
            <Field label="Tagline">
              <Input value={draft.tagline} onChange={(e) => set({ tagline: e.target.value })} placeholder="Optional — a line under the title." />
            </Field>
          </Stack>
        </CardSection>

        <CardSection title="Style" description="How the board looks. Changing it never changes the challenges or their answers.">
          <Stack gap={12}>
            <Field label="Style" hint={theme.description}>
              <Select value={theme.id} onChange={(e) => pickStyle(styleChoices.find((t) => t.id === e.target.value) ?? theme)}>
                {styleChoices.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                    {t.retired ? ' (retired)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            {describeRequirements(theme) && <Callout>{describeRequirements(theme)}</Callout>}
          </Stack>
        </CardSection>

        {ConfigEditor && (
          <Suspense fallback={<CenteredSpinner />}>
            <ConfigEditor value={{ ...theme.defaultConfig(), ...(draft.themeConfig ?? {}) }} onChange={(themeConfig) => set({ themeConfig })} />
          </Suspense>
        )}

        <CardSection title="How it’s played">
          <Stack gap={16}>
            {!required.playMode && (
              <>
                <Segmented<'board' | 'path'>
                  value={draft.playMode}
                  onChange={(playMode) => set({ playMode })}
                  options={[
                    { value: 'board', label: 'Board — work in parallel' },
                    { value: 'path', label: 'Path — one at a time' },
                  ]}
                />
                <Callout>
                  {draft.playMode === 'board'
                    ? 'Each team sees every live stage in its current section at once, and teammates can split them up. A stage marked as a checkpoint starts a new section that opens only when everything above it is solved.'
                    : 'Everyone on a team sees the same single stage, in order.'}
                </Callout>
              </>
            )}
            <Field label="Time budget for a team" hint="Used by the forecast on the Stages page. Players never see it.">
              <NumberInput integer min={10} max={100000} value={draft.targetMinutes} onChange={(v) => set({ targetMinutes: v ?? 150 })} suffix="min" />
            </Field>
            <MarkdownField
              label="Waiting screen note"
              value={draft.waitingNote}
              onChange={(waitingNote) => set({ waitingNote })}
              rows={2}
              placeholder="e.g. Waiting for the rest of your team to sign in."
              hint="Shown while a team is waiting for everyone to sign in."
            />
            <Switch
              checked={required.showStageNumbers ?? draft.showStageNumbers}
              disabled={required.showStageNumbers != null}
              onCheckedChange={(showStageNumbers) => set({ showStageNumbers })}
              label="Show stage numbers"
              hint={required.showStageNumbers != null ? `Set by the ${theme.label} style.` : '“Stage 04” above each title, “#04” on the board.'}
            />
            <Switch
              checked={required.showStageTotal ?? draft.showStageTotal}
              disabled={required.showStageTotal != null}
              onCheckedChange={(showStageTotal) => set({ showStageTotal })}
              label="Show how many stages there are"
              hint={
                required.showStageTotal != null
                  ? `Set by the ${theme.label} style.`
                  : '“4 / 12 solved”. Off keeps them guessing how much is left — later sections stay secret either way.'
              }
            />
          </Stack>
        </CardSection>

        <CardSection title="Finish screen" description="What this puzzle’s team sees after its last live stage.">
          <Stack>
            <Field label="Headline">
              <Input value={draft.completeTitle} onChange={(e) => set({ completeTitle: e.target.value })} />
            </Field>
            <MarkdownField label="Message" value={draft.completeBody} onChange={(completeBody) => set({ completeBody })} tokens rows={5} />
            <Field label="Image" hint="Optional — a photo of the prize, perhaps.">
              <ImageListEditor
                images={draft.completeImage ? [{ path: draft.completeImage }] : []}
                onChange={(imgs) => {
                  const next = imgs[imgs.length - 1]?.path ?? null;
                  if (draft.completeImage && draft.completeImage !== next && draft.completeImage !== saved.completeImage) {
                    backend().media.remove([draft.completeImage]).catch(() => undefined);
                  }
                  set({ completeImage: next });
                }}
                max={2}
                captions={false}
              />
            </Field>
          </Stack>
        </CardSection>

        <FinaleCard draft={draft} set={set} />

        <CardSection title="Private notes">
          <TextArea rows={3} value={draft.gmNotes} onChange={(e) => set({ gmNotes: e.target.value })} placeholder="Who it’s for, where the prize is hidden, anything to remember on the day." />
        </CardSection>

        <CardSection title="Manage">
          <div className={s.rowItem} style={{ paddingTop: 0, borderTop: 0 }}>
            <div className={s.rowText}>
              <div className={s.rowTitle}>{saved.archived ? 'Restore this puzzle' : 'Archive this puzzle'}</div>
              <div className={s.rowSub}>
                {saved.archived
                  ? 'Puts it back in the puzzle list and switcher.'
                  : 'For when it’s over: hides it from the puzzle list and switcher, keeps everything. Find it later in Library → Previous puzzles.'}
              </div>
            </div>
            <Button icon={saved.archived ? <ArchiveRestore /> : <Archive />} onClick={() => archiveNow(!saved.archived)} loading={archive.isPending}>
              {saved.archived ? 'Restore' : 'Archive'}
            </Button>
          </div>
          <div className={s.rowItem}>
            <div className={s.rowText}>
              <div className={s.rowTitle}>Reset this puzzle’s teams</div>
              <div className={s.rowSub}>Every team playing “{saved.name}” goes back to the start. Other puzzles aren’t touched.</div>
            </div>
            <Button variant="dangerGhost" icon={<RotateCcw />} onClick={() => setConfirm('reset')}>
              Reset
            </Button>
          </div>
          <div className={s.rowItem}>
            <div className={s.rowText}>
              <div className={s.rowTitle}>Delete this puzzle</div>
              <div className={s.rowSub}>Deletes the puzzle and all of its stages. Only possible once no team plays it.</div>
            </div>
            <Button variant="dangerGhost" icon={<Trash2 />} onClick={() => setConfirm('delete')} disabled={saved.teamCount > 0}>
              Delete
            </Button>
          </div>
        </CardSection>
      </Stack>

      {dirty && (
        <div className={s.saveBar}>
          <span>Unsaved changes</span>
          <Button variant="ghost" size="sm" onClick={() => setDraft(saved)} style={{ color: 'inherit' }}>
            Discard
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={save.isPending}
            onClick={() =>
              save.mutate(
                // The style's requirements always win, whatever an older draft says.
                [saved.id, { ...(Object.fromEntries(FIELDS.map((k) => [k, draft[k]])) as Partial<Campaign>), ...requirementsPatch(theme) }],
                { onSuccess: (r) => setDraft(r) },
              )
            }
          >
            Save
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirm === 'reset'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Reset “${saved.name}”?`}
        body="Every solve, timer and counter for this puzzle’s teams is wiped. This can’t be undone."
        requireText="RESET"
        confirmLabel="Reset this puzzle"
        onConfirm={() => reset.mutateAsync([saved.id])}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Delete “${saved.name}” forever?`}
        body={`This deletes the puzzle and all ${saved.stageCount} of its stages, photos included. It can’t be undone.`}
        requireText="DELETE"
        confirmLabel="Delete puzzle"
        onConfirm={remove}
      />
    </>
  );
}

/** Where the prize is: revealed on the finish screen only once the whole team is done. */
export function FinaleCard({ draft, set }: { draft: Campaign; set: (patch: Partial<Campaign>) => void }) {
  const [paste, setPaste] = useState('');
  const parsed = parseLatLng(paste);
  const has = draft.finaleLat != null && draft.finaleLng != null;
  const round6 = (v: number) => Math.round(v * 1e6) / 1e6;
  return (
    <CardSection title="The finale" icon={<MapPin />} description="The spot where the prize is hidden. Shown on the finish screen — and never sent to anyone until their team has solved everything.">
      <Stack>
        <Suspense fallback={<CenteredSpinner />}>
          <FinaleMap lat={draft.finaleLat} lng={draft.finaleLng} onPick={(p) => set({ finaleLat: round6(p.lat), finaleLng: round6(p.lng) })} />
        </Suspense>
        <Row>
          <Field label="Latitude">
            <NumberInput min={-90} max={90} value={draft.finaleLat} onChange={(finaleLat) => set({ finaleLat })} placeholder="48.8584" />
          </Field>
          <Field label="Longitude">
            <NumberInput min={-180} max={180} value={draft.finaleLng} onChange={(finaleLng) => set({ finaleLng })} placeholder="2.2945" />
          </Field>
        </Row>
        <Field label="Or paste from Google Maps" hint="Right-click the spot in Google Maps and click the coordinates at the top to copy them.">
          <div style={{ display: 'flex', gap: 8 }}>
            <Input value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="48.858400, 2.294500" mono invalid={!!paste.trim() && !parsed} />
            <Button disabled={!parsed} onClick={() => parsed && (set({ finaleLat: round6(parsed.lat), finaleLng: round6(parsed.lng) }), setPaste(''))}>
              Use
            </Button>
          </div>
        </Field>
        <Field label="Heading" hint="Above the coordinates.">
          <Input value={draft.finaleLabel} onChange={(e) => set({ finaleLabel: e.target.value })} placeholder="Your prize is buried here" />
        </Field>
        <MarkdownField label="Note under it" value={draft.finaleNote} onChange={(finaleNote) => set({ finaleNote })} rows={3} tokens placeholder="Bring a shovel. And a flashlight. {player}, you're digging." />
        <Switch checked={draft.finaleMapLink} onCheckedChange={(finaleMapLink) => set({ finaleMapLink })} label="Show an “Open in Google Maps” button" hint="Off: they get the numbers and have to put them into a map themselves." />
        {has && (
          <a href={`https://www.google.com/maps/search/?api=1&query=${draft.finaleLat},${draft.finaleLng}`} target="_blank" rel="noreferrer" style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ExternalLink size={13} /> Check it in Google Maps
          </a>
        )}
        {!has && <Callout tone="warn">No location yet. Without one, the finish screen shows just your message.</Callout>}
        {has && (
          <div>
            <Button variant="ghost" size="sm" onClick={() => set({ finaleLat: null, finaleLng: null })}>
              Clear location
            </Button>
          </div>
        )}
      </Stack>
    </CardSection>
  );
}
