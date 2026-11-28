import { ExternalLink, MapPin, RotateCcw } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { parseLatLng } from '../../stages/geo/units';
import { backend } from '../../lib/backend';
import { ImageListEditor, MarkdownField } from '../../stages/shared/EditorKit';
import { Button, CardSection, CenteredSpinner, ConfirmDialog, Field, Input, NumberInput, Row, Segmented, Stack, Switch } from '../../ui';
import { Callout } from '../../stages/shared/EditorKit';
import { adminApi, useDashboard, useGmMutation, type Settings } from '../api';
import { PageHeader } from '../components/bits';
import s from '../admin.module.css';

// The map library is big; load it only when this page is open.
const FinaleMap = lazy(() => import('../components/FinaleMap'));

export function SettingsPage() {
  const dash = useDashboard();
  const [draft, setDraft] = useState<Settings | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const save = useGmMutation(adminApi.saveSettings, { success: 'Settings saved' });
  const resetAll = useGmMutation(adminApi.resetAll, { success: 'Everyone’s progress was reset' });

  useEffect(() => {
    if (dash.data && !draft) setDraft(dash.data.settings);
  }, [dash.data, draft]);

  const saved = dash.data?.settings;
  const dirty = useMemo(() => {
    if (!draft || !saved) return false;
    const keys: (keyof Settings)[] = [
      'title',
      'tagline',
      'signinNote',
      'completeTitle',
      'completeBody',
      'completeImage',
      'showStageNumbers',
      'showStageTotal',
      'defaultAttemptsPerMinute',
      'playMode',
      'finaleLat',
      'finaleLng',
      'finaleLabel',
      'finaleNote',
      'finaleMapLink',
      'waitingNote',
      'targetMinutes',
    ];
    return keys.some((k) => draft[k] !== saved[k]);
  }, [draft, saved]);

  if (!draft || !saved) return <CenteredSpinner />;
  const set = (patch: Partial<Settings>) => setDraft({ ...draft, ...patch });

  return (
    <>
      <PageHeader title="Settings" description="Game-wide copy and defaults. Changes reach players within seconds." />
      <Stack gap={20}>
        <CardSection title="How it’s played">
          <Stack gap={16}>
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
                : 'Everyone on a team sees the same single stage, in order — the original Gauntlet.'}
            </Callout>
            <Field label="Time budget for a team" hint="Used by the forecast on the Stages page. Players never see it.">
              <NumberInput integer min={10} max={100000} value={draft.targetMinutes} onChange={(v) => set({ targetMinutes: v ?? 150 })} suffix="min" />
            </Field>
            <MarkdownField
              label="Waiting screen note"
              value={draft.waitingNote}
              onChange={(waitingNote) => set({ waitingNote })}
              rows={2}
              placeholder="e.g. Your teammate has a box too. Go and make them open it."
              hint="Shown while a team is waiting for everyone to sign in."
            />
          </Stack>
        </CardSection>

        <CardSection title="Sign-in screen">
          <Stack>
            <Field label="Game title" hint="Shown on the sign-in screen, in the header and as the browser tab title.">
              <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <Field label="Tagline">
              <Input value={draft.tagline} onChange={(e) => set({ tagline: e.target.value })} placeholder="Every lock has a key." />
            </Field>
            <MarkdownField label="Note under the form" value={draft.signinNote} onChange={(signinNote) => set({ signinNote })} rows={3} placeholder="e.g. Your key is hidden somewhere you’d least expect." />
          </Stack>
        </CardSection>

        <CardSection title="Finish screen" description="What they see after the last live stage.">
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

        <CardSection title="Progress display">
          <Stack gap={16}>
            <Switch checked={draft.showStageNumbers} onCheckedChange={(showStageNumbers) => set({ showStageNumbers })} label="Show stage numbers" hint="“Stage 04” above each title, “#04” on the board." />
            <Switch
              checked={draft.showStageTotal}
              onCheckedChange={(showStageTotal) => set({ showStageTotal })}
              label="Show how many stages there are"
              hint="“4 / 12 solved”. Off keeps them guessing how much is left — later sections stay secret either way."
            />
          </Stack>
        </CardSection>

        <CardSection title="Defaults">
          <Field label="Guesses per minute" hint="For answer-style stages that don’t set their own limit. 0 = unlimited.">
            <NumberInput integer min={0} max={600} value={draft.defaultAttemptsPerMinute} onChange={(v) => set({ defaultAttemptsPerMinute: v ?? 6 })} suffix="/ min" />
          </Field>
        </CardSection>

        <CardSection title="Danger zone">
          <div className={s.rowItem} style={{ paddingTop: 0, borderTop: 0 }}>
            <div className={s.rowText}>
              <div className={s.rowTitle}>Reset everyone’s progress</div>
              <div className={s.rowSub}>Every team — real and playtest — goes back to the start. Teams, players, stages and messages are kept. (To reset one team, use its page.)</div>
            </div>
            <Button variant="dangerGhost" icon={<RotateCcw />} onClick={() => setConfirmReset(true)}>
              Reset all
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
          <Button variant="primary" size="sm" loading={save.isPending} onClick={() => save.mutate([draft], { onSuccess: (r) => setDraft(r) })}>
            Save
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset everyone’s progress?"
        body="Every solve, timer, counter and best score for every team is wiped. This can’t be undone."
        requireText="RESET"
        confirmLabel="Reset everything"
        onConfirm={() => resetAll.mutateAsync([])}
      />
    </>
  );
}

/** Where the prize is: revealed on the finish screen only once the whole team is done. */
function FinaleCard({ draft, set }: { draft: Settings; set: (patch: Partial<Settings>) => void }) {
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
            <NumberInput min={-90} max={90} value={draft.finaleLat} onChange={(finaleLat) => set({ finaleLat })} placeholder="38.2611" />
          </Field>
          <Field label="Longitude">
            <NumberInput min={-180} max={180} value={draft.finaleLng} onChange={(finaleLng) => set({ finaleLng })} placeholder="-77.1719" />
          </Field>
        </Row>
        <Field label="Or paste from Google Maps" hint="Right-click the spot in Google Maps and click the coordinates at the top to copy them.">
          <div style={{ display: 'flex', gap: 8 }}>
            <Input value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="38.261100, -77.171900" mono invalid={!!paste.trim() && !parsed} />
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
