import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { Button, CardSection, Field, IconButton, Input, Row, Select, Stack } from '../../ui';
import { AttemptLimitField, Callout, ImageListEditor } from '../shared/EditorKit';
import { newId } from '../shared/play';
import type { EditorProps } from '../types';
import type { OrderItem, OrderPublic, OrderSecret } from './index';
import g from '../shared/games.module.css';

/** The list here IS the right order. Players get it shuffled. */
export default function OrderEditor({ value, onChange }: EditorProps<OrderPublic, OrderSecret>) {
  const p = value.public;
  const items = p.items ?? [];
  const save = (next: OrderItem[], patch: Partial<OrderPublic> = {}) =>
    onChange({ public: { ...p, ...patch, items: next }, secret: { ...value.secret, order: next.map((x) => x.id) } });
  const set = (patch: Partial<OrderPublic>) => save(items, patch);

  // Older drafts may lack the secret order; keep it in step with the list.
  useEffect(() => {
    if ((value.secret.order ?? []).join() !== items.map((x) => x.id).join()) save(items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = (i: number, d: number) => {
    const next = items.slice();
    const [it] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + d)), 0, it);
    save(next);
  };
  return (
    <Stack>
      <CardSection title="Rules">
        <Stack gap={14}>
          <Row>
            <Field label="Top of the list means">
              <Input value={p.topLabel} onChange={(e) => set({ topLabel: e.target.value })} placeholder="Watched first" />
            </Field>
            <Field label="Bottom of the list means">
              <Input value={p.bottomLabel} onChange={(e) => set({ bottomLabel: e.target.value })} placeholder="Watched last" />
            </Field>
          </Row>
          <Row>
            <Field label="After each try they see">
              <Select value={p.feedback} onChange={(e) => set({ feedback: e.target.value as OrderPublic['feedback'] })}>
                <option value="count">How many are in the right spot</option>
                <option value="positions">Which ones are in the right spot</option>
                <option value="none">Just right or wrong</option>
              </Select>
            </Field>
            <AttemptLimitField value={value.secret.attemptsPerMinute} onChange={(attemptsPerMinute) => onChange({ ...value, secret: { ...value.secret, attemptsPerMinute } })} hint="Submissions per minute. Low stops brute-forcing a short list." />
          </Row>
          <Row>
            <Field label="Link label">
              <Input value={p.link?.label ?? ''} onChange={(e) => set({ link: { label: e.target.value, url: p.link?.url ?? '' } })} placeholder="My Letterboxd diary" />
            </Field>
            <Field label="Link URL" hint="Optional — where they’ll find the answers.">
              <Input value={p.link?.url ?? ''} onChange={(e) => set({ link: e.target.value.trim() ? { label: p.link?.label ?? '', url: e.target.value.trim() } : null })} placeholder="https://letterboxd.com/you/films/diary/" />
            </Field>
          </Row>
        </Stack>
      </CardSection>
      <CardSection
        title={`Items, in the right order (${items.length})`}
        actions={
          <Button size="sm" icon={<Plus />} onClick={() => save([...items, { id: newId('o'), label: '', sub: '', image: null }])}>
            Add item
          </Button>
        }
      >
        <Stack gap={10}>
          <Callout>Put these in the <b>correct</b> order. Players get them shuffled and never see this order.</Callout>
          {items.map((it, i) => (
            <div key={it.id} className={g.editItem}>
              <div className={g.editRow}>
                <span className={g.num}>{i + 1}</span>
                <Input value={it.label} onChange={(e) => save(items.map((x) => (x.id === it.id ? { ...x, label: e.target.value } : x)))} placeholder="Label (e.g. the film)" />
                <IconButton size="sm" label="Move up" icon={<ArrowUp />} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton size="sm" label="Move down" icon={<ArrowDown />} disabled={i === items.length - 1} onClick={() => move(i, 1)} />
                <IconButton size="sm" label="Remove" variant="dangerGhost" icon={<Trash2 />} onClick={() => save(items.filter((x) => x.id !== it.id))} />
              </div>
              <Input value={it.sub} onChange={(e) => save(items.map((x) => (x.id === it.id ? { ...x, sub: e.target.value } : x)))} placeholder="Second line (optional) — but don’t give the date away!" />
              <ImageListEditor images={it.image ? [it.image] : []} onChange={(imgs) => save(items.map((x) => (x.id === it.id ? { ...x, image: imgs[imgs.length - 1] ?? null } : x)))} max={2} captions={false} />
            </div>
          ))}
        </Stack>
      </CardSection>
    </Stack>
  );
}
