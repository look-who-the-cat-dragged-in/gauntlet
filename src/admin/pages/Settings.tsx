import { RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { Callout, MarkdownField } from '../../stages/shared/EditorKit';
import { Button, CardSection, CenteredSpinner, ConfirmDialog, Field, Input, NumberInput, Stack } from '../../ui';
import { adminApi, useDashboard, useGmMutation, type Settings } from '../api';
import { PageHeader } from '../components/bits';
import s from '../admin.module.css';

/**
 * Site-wide settings: the sign-in screen (everyone sees it before we know
 * which puzzle they're on) and defaults. Each puzzle's own copy, theme,
 * finish screen and prize live on its page under Puzzles.
 */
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
    const keys: (keyof Settings)[] = ['title', 'tagline', 'signinNote', 'defaultAttemptsPerMinute'];
    return keys.some((k) => draft[k] !== saved[k]);
  }, [draft, saved]);

  if (!draft || !saved) return <CenteredSpinner />;
  const set = (patch: Partial<Settings>) => setDraft({ ...draft, ...patch });

  return (
    <>
      <PageHeader title="Settings" description="Site-wide: the sign-in screen and defaults every puzzle shares." />
      <Stack gap={20}>
        <Callout>
          Each puzzle’s title, theme, finish screen and hidden prize are set on its own page — see{' '}
          <Link to={`/${ADMIN_PATH}/puzzles`}>Puzzles</Link>.
        </Callout>
        <CardSection title="Sign-in screen" description="Everyone sees this before signing in, whichever puzzle they’re on.">
          <Stack>
            <Field label="Site title" hint="Shown on the sign-in screen.">
              <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <Field label="Tagline">
              <Input value={draft.tagline} onChange={(e) => set({ tagline: e.target.value })} placeholder="Optional — a line under the title." />
            </Field>
            <MarkdownField label="Note under the form" value={draft.signinNote} onChange={(signinNote) => set({ signinNote })} rows={3} placeholder="e.g. Your key is hidden somewhere you’d least expect." />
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
              <div className={s.rowSub}>Every team in every puzzle — real and playtest — goes back to the start. Teams, players, stages and messages are kept. (To reset one puzzle or one team, use its page.)</div>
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
        body="Every solve, timer, counter and best score for every team in every puzzle is wiped. This can’t be undone."
        requireText="RESET"
        confirmLabel="Reset everything"
        onConfirm={() => resetAll.mutateAsync([])}
      />
    </>
  );
}
