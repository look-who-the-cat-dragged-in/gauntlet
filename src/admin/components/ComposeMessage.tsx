import { Flame, Lightbulb, Mail, Send, Trash2, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLatest } from '../../lib/hooks';
import { MarkdownField } from '../../stages/shared/EditorKit';
import { Button, Dialog, Field, Segmented, Select, Stack } from '../../ui';
import { adminApi, allStageTitles, useGmMutation, type Dashboard, type MessageKind } from '../api';
import { Avatar, presenceOf, whereIs } from './bits';
import { clearDraft, draftKey, loadDraft, saveDraft } from './messageDraft';
import s from '../admin.module.css';

const KINDS = [
  { value: 'hint', label: 'Hint', icon: <Lightbulb /> },
  { value: 'note', label: 'Note', icon: <Mail /> },
  { value: 'taunt', label: 'Taunt', icon: <Flame /> },
] as const;

const PLACEHOLDER: Record<MessageKind, string> = {
  hint: 'Have you tried reading it backwards?',
  note: 'Dinner’s at 7. The puzzles will still be here.',
  taunt: '{player}, {teammate} is doing all the work.',
};

/**
 * Send a hint, note or taunt to one person, a whole team, or everyone. Each
 * recipient shows what they're on right now, so a taunt can land exactly
 * when it hurts most.
 *
 * What you type is kept as a draft (see messageDraft.ts) until it's sent, so
 * closing the dialog or leaving the page never loses it.
 */
export function ComposeMessage({
  open,
  onOpenChange,
  dash,
  initialPlayer,
  initialTeam,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  dash: Dashboard;
  initialPlayer?: string;
  initialTeam?: string;
}) {
  const { players, teams, stages } = dash;
  // Players may be in any puzzle, so name what they have open from every puzzle's stages.
  const titles = allStageTitles(dash);
  const [to, setTo] = useState<string[]>([]);
  const [kind, setKind] = useState<MessageKind>('taunt');
  const [body, setBody] = useState('');
  const [stageMode, setStageMode] = useState<'viewing' | 'none' | string>('viewing');
  const send = useGmMutation(adminApi.sendMessage, { success: (r) => `Sent to ${r.count} player${r.count === 1 ? '' : 's'}` });
  const key = draftKey(initialPlayer, initialTeam);
  /** True when the box was filled from a saved draft (shows the "Discard draft" button). */
  const [restored, setRestored] = useState(false);

  // Set the form up ONCE each time the dialog opens. The player list refreshes
  // every few seconds; it used to be a trigger here too, so the message you
  // were typing was wiped on every refresh. Now it's only read, never watched.
  const playersRef = useLatest(players);
  const wasOpen = useRef(false);
  useEffect(() => {
    const justOpened = open && !wasOpen.current;
    wasOpen.current = open;
    if (!justOpened) return;
    const everyoneNow = playersRef.current;
    const draft = loadDraft(key);
    if (draft) {
      setBody(draft.body);
      setKind(draft.kind);
      setStageMode(draft.stageMode);
      // Keep only recipients who still exist.
      const known = new Set(everyoneNow.map((p) => p.id));
      setTo(draft.to.filter((id) => known.has(id)));
      setRestored(true);
      return;
    }
    if (initialPlayer) setTo([initialPlayer]);
    else if (initialTeam) setTo(everyoneNow.filter((p) => p.teamId === initialTeam).map((p) => p.id));
    else setTo(everyoneNow.length === 1 ? [everyoneNow[0].id] : []);
    setBody('');
    setKind('taunt');
    setStageMode('viewing');
    setRestored(false);
  }, [open, key, initialPlayer, initialTeam, playersRef]);

  // Keep the draft as you type (and as you change who it's to, or what kind it is).
  useEffect(() => {
    if (open) saveDraft(key, { body, kind, stageMode, to });
  }, [open, key, body, kind, stageMode, to]);

  const discard = () => {
    clearDraft(key);
    setBody('');
    setRestored(false);
  };

  const byTeam = useMemo(() => teams.map((t) => ({ t, members: players.filter((p) => p.teamId === t.id) })).filter((x) => x.members.length), [teams, players]);
  const toggle = (id: string) => setTo((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const toggleTeam = (ids: string[]) => setTo((cur) => (ids.every((id) => cur.includes(id)) ? cur.filter((x) => !ids.includes(x)) : [...new Set([...cur, ...ids])]));
  const everyone = to.length === 0;
  const realPlayers = players.filter((p) => !teams.find((t) => t.id === p.teamId)?.isTest);
  const targets = everyone ? realPlayers : players.filter((p) => to.includes(p.id));

  const submit = async () => {
    if (kind === 'hint' && stageMode === 'viewing') {
      // Pin each hint to whatever that person has open (nothing, if they're on the board).
      const byStage = new Map<string | null, string[]>();
      for (const p of targets) byStage.set(p.viewingStageId, [...(byStage.get(p.viewingStageId) ?? []), p.id]);
      for (const [stageId, ids] of byStage) await send.mutateAsync([ids, kind, body, stageId]);
    } else {
      const stageId = kind === 'hint' && stageMode !== 'none' ? stageMode : null;
      await send.mutateAsync([everyone ? null : to, kind, body, stageId]);
    }
    // Sent: the draft has done its job. (If sending failed we never get here, so it's kept.)
    clearDraft(key);
    setBody('');
    setRestored(false);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Send a message"
      description="It pops up on their screen within about 15 seconds if they’re playing, or the next time they open the game."
      width={600}
      footer={
        <>
          {body.trim() && (
            <Button variant="ghost" icon={<Trash2 />} onClick={discard} style={{ marginRight: 'auto' }}>
              Discard draft
            </Button>
          )}
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {body.trim() ? 'Close (keep draft)' : 'Cancel'}
          </Button>
          <Button variant="primary" icon={<Send />} disabled={!body.trim() || !targets.length} loading={send.isPending} onClick={submit}>
            Send{targets.length > 1 ? ` to ${targets.length}` : ''}
          </Button>
        </>
      }
    >
      <Stack gap={16}>
        <Field label="To" hint={everyone ? `Nobody selected — this goes to every player on a real team, in every puzzle (${realPlayers.length}). Playtest teams are left out.` : undefined}>
          <div className={s.composeTeams}>
            {byTeam.map(({ t, members }) => {
              const ids = members.map((m) => m.id);
              const all = ids.every((id) => to.includes(id));
              return (
                <div key={t.id} className={s.composeTeam}>
                  <button type="button" className={s.recipient} aria-pressed={all} onClick={() => toggleTeam(ids)}>
                    <Users size={14} />
                    {t.name}
                    {t.isTest ? ' · test' : ''}
                  </button>
                  {members.map((p) => (
                    <button key={p.id} type="button" className={s.recipient} aria-pressed={to.includes(p.id)} onClick={() => toggle(p.id)} title={whereIs(p, titles)}>
                      <Avatar name={p.displayName} size="sm" presence={presenceOf(p)} />
                      <span>
                        {p.displayName}
                        <small className={s.recipientWhere}>{whereIs(p, titles)}</small>
                      </span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </Field>
        <Field label="Kind">
          <Segmented value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.value, label: k.label, icon: k.icon }))} />
        </Field>
        {kind === 'hint' && (
          <Field label="Pin to stage" hint="Pinned hints stay available under that stage’s title.">
            <Select value={stageMode} onChange={(e) => setStageMode(e.target.value)}>
              <option value="viewing">Whatever each of them has open right now</option>
              <option value="none">Don’t pin it</option>
              {stages.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.number != null ? `${st.number}. ` : 'Draft · '}
                  {st.title}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <MarkdownField
          label="Message"
          value={body}
          onChange={setBody}
          placeholder={PLACEHOLDER[kind]}
          rows={4}
          hint={
            <span className={s.tokenHint}>
              {restored ? 'Your unsent draft — picked up where you left off. ' : body.trim() ? 'Saved as you type, so it’s safe to close this or leave the page. ' : ''}
              Filled in per person: <code>{'{player}'}</code> their name · <code>{'{teammate}'}</code> the others on their team · <code>{'{team}'}</code> ·{' '}
              <code>{'{solved}'}</code> <code>{'{remaining}'}</code> <code>{'{percent}'}</code>
            </span>
          }
        />
      </Stack>
    </Dialog>
  );
}
