import { Flame, Lightbulb, Mail, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MarkdownField } from '../../stages/shared/EditorKit';
import { Button, Dialog, Field, Segmented, Select, Stack } from '../../ui';
import { adminApi, useGmMutation, type AdminMessage, type PlayerSummary, type StageSummary } from '../api';
import { Avatar } from './bits';
import s from '../admin.module.css';

const KINDS = [
  { value: 'hint', label: 'Hint', icon: <Lightbulb /> },
  { value: 'note', label: 'Note', icon: <Mail /> },
  { value: 'taunt', label: 'Taunt', icon: <Flame /> },
] as const;

const PLACEHOLDER: Record<AdminMessage['kind'], string> = {
  hint: 'Have you tried reading it backwards?',
  note: 'Dinner’s at 7. The puzzles will still be here.',
  taunt: 'Someone else did this one in four minutes.',
};

export function ComposeMessage({
  open,
  onOpenChange,
  players,
  stages,
  initialPlayer,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  players: PlayerSummary[];
  stages: StageSummary[];
  initialPlayer?: string;
}) {
  const [to, setTo] = useState<string[]>([]);
  const [kind, setKind] = useState<AdminMessage['kind']>('hint');
  const [body, setBody] = useState('');
  const [stageMode, setStageMode] = useState<'current' | 'none' | string>('current');
  const send = useGmMutation(adminApi.sendMessage, { success: (r) => `Sent to ${r.count} player${r.count === 1 ? '' : 's'}` });

  useEffect(() => {
    if (open) {
      setTo(initialPlayer ? [initialPlayer] : players.length === 1 ? [players[0].id] : []);
      setBody('');
      setKind('hint');
      setStageMode('current');
    }
  }, [open, initialPlayer, players]);

  const toggle = (id: string) => setTo((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  const everyone = to.length === 0;
  const targets = everyone ? players : players.filter((p) => to.includes(p.id));

  const submit = async () => {
    // Hints pinned to "their current stage" are sent per player so each lands on the right stage.
    if (kind === 'hint' && stageMode === 'current') {
      const byStage = new Map<string | null, string[]>();
      for (const p of targets) {
        const list = byStage.get(p.currentStageId) ?? [];
        list.push(p.id);
        byStage.set(p.currentStageId, list);
      }
      for (const [stageId, ids] of byStage) await send.mutateAsync([ids, kind, body, stageId]);
    } else {
      const stageId = kind === 'hint' && stageMode !== 'none' ? stageMode : null;
      await send.mutateAsync([everyone ? null : to, kind, body, stageId]);
    }
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Send a message"
      description="It pops up the next time they look at the game — usually within 15 seconds if they’re playing."
      width={560}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" icon={<Send />} disabled={!body.trim() || !players.length} loading={send.isPending} onClick={submit}>
            Send{targets.length > 1 ? ` to ${targets.length}` : ''}
          </Button>
        </>
      }
    >
      <Stack gap={16}>
        <Field label="To" hint={everyone ? 'Nobody selected — this goes to every player.' : undefined}>
          <div className={s.recipients}>
            {players.map((p) => (
              <button key={p.id} type="button" className={s.recipient} aria-pressed={to.includes(p.id)} onClick={() => toggle(p.id)}>
                <Avatar name={p.displayName} size="sm" />
                {p.displayName}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Kind">
          <Segmented value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.value, label: k.label, icon: k.icon }))} />
        </Field>
        {kind === 'hint' && (
          <Field label="Pin to stage" hint="Pinned hints stay available under that stage’s title.">
            <Select value={stageMode} onChange={(e) => setStageMode(e.target.value)}>
              <option value="current">Whatever stage they’re on now</option>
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
        <MarkdownField label="Message" value={body} onChange={setBody} placeholder={PLACEHOLDER[kind]} rows={4} />
      </Stack>
    </Dialog>
  );
}
