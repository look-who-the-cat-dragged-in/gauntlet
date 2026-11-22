import { RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { backend } from '../../lib/backend';
import { ImageListEditor, MarkdownField } from '../../stages/shared/EditorKit';
import { Button, CardSection, CenteredSpinner, ConfirmDialog, Field, Input, NumberInput, Stack, Switch } from '../../ui';
import { adminApi, useDashboard, useGmMutation, type Settings } from '../api';
import { PageHeader } from '../components/bits';
import s from '../admin.module.css';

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
    const keys: (keyof Settings)[] = ['title', 'tagline', 'signinNote', 'completeTitle', 'completeBody', 'completeImage', 'showStageNumbers', 'showStageTotal', 'defaultAttemptsPerMinute'];
    return keys.some((k) => draft[k] !== saved[k]);
  }, [draft, saved]);

  if (!draft || !saved) return <CenteredSpinner />;
  const set = (patch: Partial<Settings>) => setDraft({ ...draft, ...patch });

  return (
    <>
      <PageHeader title="Settings" description="Game-wide copy and defaults. Changes reach players within seconds." />
      <Stack gap={20}>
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

        <CardSection title="Progress display">
          <Stack gap={16}>
            <Switch checked={draft.showStageNumbers} onCheckedChange={(showStageNumbers) => set({ showStageNumbers })} label="Show stage numbers" hint="“Stage 04” above each title." />
            <Switch
              checked={draft.showStageTotal}
              onCheckedChange={(showStageTotal) => set({ showStageTotal })}
              label="Show how many stages there are"
              hint="“Stage 4 / 12”. Off keeps them guessing how far is left."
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
              <div className={s.rowSub}>Every player goes back to the first stage. Players, stages and messages are kept.</div>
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
        body="Every solve, timer, counter and best score for every player is wiped. This can’t be undone."
        requireText="RESET"
        confirmLabel="Reset everything"
        onConfirm={() => resetAll.mutateAsync([])}
      />
    </>
  );
}
