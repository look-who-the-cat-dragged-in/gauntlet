import { Inbox, Lightbulb, Mail, Flame } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fmtAgo } from '../lib/format';
import { Button, Dialog, EmptyState, Markdown } from '../ui';
import type { MessageKind, PlayerMessage } from './api';
import s from './player.module.css';

export const KIND_META: Record<MessageKind, { label: string; icon: typeof Lightbulb }> = {
  hint: { label: 'A hint', icon: Lightbulb },
  note: { label: 'A note', icon: Mail },
  taunt: { label: 'A taunt', icon: Flame },
};

function KindLabel({ kind }: { kind: MessageKind }) {
  const { label, icon: Icon } = KIND_META[kind];
  return (
    <span className={[s.msgKind, s[kind]].join(' ')}>
      <Icon />
      {label} from the Game Master
    </span>
  );
}

/** Shows unseen messages one at a time, then acknowledges them. */
export function MessageQueue({ messages, onAck }: { messages: PlayerMessage[]; onAck: (ids: string[]) => void }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(messages.length > 0);
  useEffect(() => {
    if (messages.length) {
      setOpen(true);
      setIndex((i) => Math.min(i, messages.length - 1));
    }
  }, [messages.length]);
  const m = messages[index];
  if (!m) return null;
  const last = index >= messages.length - 1;
  const finish = () => {
    setOpen(false);
    setIndex(0);
    onAck(messages.map((x) => x.id));
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => (o ? setOpen(true) : finish())}
      title={<KindLabel kind={m.kind} />}
      width={460}
      footer={
        <>
          {messages.length > 1 && (
            <span style={{ marginRight: 'auto', alignSelf: 'center', fontSize: 13, color: 'var(--text-3)' }}>
              {index + 1} of {messages.length}
            </span>
          )}
          <Button variant="primary" onClick={() => (last ? finish() : setIndex(index + 1))} autoFocus>
            {last ? 'Got it' : 'Next'}
          </Button>
        </>
      }
    >
      <Markdown className={s.msgBody} text={m.body} />
      <div className={s.msgMeta}>{fmtAgo(m.createdAt)}</div>
    </Dialog>
  );
}

export function InboxDialog({ open, onOpenChange, messages }: { open: boolean; onOpenChange: (o: boolean) => void; messages: PlayerMessage[] }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Messages" description="Everything the Game Master has sent you." width={520}>
      {messages.length === 0 ? (
        <EmptyState icon={<Inbox />} title="Nothing yet" body="Hints and notes from the Game Master will appear here." />
      ) : (
        <div className={s.inbox}>
          {messages.map((m) => (
            <div key={m.id} className={s.inboxItem}>
              <KindLabel kind={m.kind} />
              <Markdown className={s.msgBody} text={m.body} />
              <div className={s.msgMeta}>{fmtAgo(m.createdAt)}</div>
            </div>
          ))}
        </div>
      )}
    </Dialog>
  );
}

export function HintsButton({ hints }: { hints: { id: string; body: string }[] }) {
  const [open, setOpen] = useState(false);
  if (!hints.length) return null;
  return (
    <>
      <Button variant="subtle" size="sm" icon={<Lightbulb />} onClick={() => setOpen(true)}>
        {hints.length === 1 ? '1 hint' : `${hints.length} hints`}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Hints for this stage" width={480}>
        <div className={s.hintList}>
          {hints.map((h) => (
            <div key={h.id} className={s.hint}>
              <Lightbulb />
              <Markdown text={h.body} />
            </div>
          ))}
        </div>
      </Dialog>
    </>
  );
}
