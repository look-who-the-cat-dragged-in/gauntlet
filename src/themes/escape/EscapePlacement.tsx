import { ExternalLink, Eye, Sparkles, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge, Button, Field, Input, Segmented, Stack, Switch } from '../../ui';
import type { PlacementEditorProps } from '../types';
import { AfterSolvePicker } from './AfterSolvePicker';
import { floorConfig, lookOf, placeObjects } from './layout';
import { OBJECTS, ObjectArt, objectInfo } from './objects';
import { roomEntries, roomWarnings, type RoomWarning } from './plan';
import { RoomMap, type MapObject } from './RoomMap';
import type { AfterSolve, EscapeConfig, EscapePlacement as P } from './types';
import s from './escape.module.css';

/** Which moment the room map shows. */
type Moment = 'before' | 'after';

/**
 * Control panel: which object hides this stage, what it says, what happens
 * to it once solved, and where it stands — on a map of the whole room, with
 * every other object on the same floor drawn where players will see it.
 */
export default function EscapePlacement({ config, value, onChange, stageTitle, section, stages, onOpenStage }: PlacementEditorProps<EscapeConfig>) {
  const p = value as P;
  const set = (patch: Partial<P>) => onChange({ ...p, ...patch });
  const [moment, setMoment] = useState<Moment>('before');
  const [drafts, setDrafts] = useState(true);
  const [hover, setHover] = useState<string | null>(null);
  // While dragging, the map shows this spot; it's saved to the draft when you let go.
  const [dragAt, setDragAt] = useState<[number, number] | null>(null);
  const floor = floorConfig(config, section ?? 0);

  const shown: P = useMemo(() => (dragAt ? { ...p, x: dragAt[0], y: dragAt[1] } : p), [p, dragAt]);
  const { entries, hiddenDrafts } = useMemo(() => roomEntries(stages, section, shown, { drafts }), [stages, section, shown, drafts]);
  const placed = useMemo(() => placeObjects(entries), [entries]);
  const warnings = useMemo(() => roomWarnings(placed), [placed]);
  const me = placed.find((o) => o.item.current)!;
  const others = placed.filter((o) => o !== me);
  const pinOf = new Map(others.map((o, i) => [o.item.id, i + 1]));
  const draftsHere = entries.some((e) => !e.live && !e.current) || hiddenDrafts > 0;

  const kind = me.kind; // what players actually get (the room hands out a default if none is picked)
  const info = objectInfo(kind);
  const after: AfterSolve = p.afterSolve ?? 'stay';

  const mapObjects: MapObject[] = placed.map((o) => ({
    id: o.item.id,
    kind: o.kind,
    label: o.item.current ? o.label : `${pinOf.get(o.item.id)}. ${o.label} — “${o.item.title}”${o.item.live ? '' : ' (draft)'}`,
    x: o.x,
    y: o.y,
    z: o.z,
    look: lookOf(moment === 'after', o.afterSolve),
    current: o.item.current,
    draft: !o.item.live && !o.item.current,
    pin: pinOf.get(o.item.id),
  }));

  const move = (x: number, y: number, done: boolean) => {
    if (!done) return setDragAt([x, y]);
    setDragAt(null);
    set({ x, y });
  };

  return (
    <Stack gap={14}>
      <div className={s.note}>
        {section == null ? 'Drafts don’t have a floor yet.' : `On ${floor.name} (floor ${section === 0 ? 'G' : section}). Checkpoints on the Stages page decide the floor.`}
      </div>
      <Field label="Object" hint={p.object ? undefined : `Not picked yet, so players get ${info.label.toLowerCase()} (the room hands objects out in turn).`}>
        <div className={s.objectGrid}>
          {OBJECTS.map((o) => (
            <button
              key={o.id}
              type="button"
              className={[s.objectPick, o.id === kind && s.on].filter(Boolean).join(' ')}
              onClick={() => set({ object: o.id })}
              title={o.label}
              aria-pressed={o.id === kind}
            >
              <ObjectArt kind={o.id} />
            </button>
          ))}
        </div>
      </Field>
      <Field label="Name" hint={`Defaults to “${info.label}”.`}>
        <Input value={p.label ?? ''} onChange={(e) => set({ label: e.target.value })} placeholder={info.label} />
      </Field>
      <Field label="What they find when they inspect it" hint="Set up the challenge in the story. Players read this before they open it.">
        <Input value={p.prompt ?? ''} onChange={(e) => set({ prompt: e.target.value })} placeholder={`It's locked tight. Scratched into the side: “${stageTitle}”.`} />
      </Field>
      <Field label="When it’s solved" hint="What players see in the room once this challenge is beaten.">
        <AfterSolvePicker kind={kind} value={after} onChange={(afterSolve) => set({ afterSolve })} />
      </Field>
      <Field
        label="Where it stands"
        hint={
          others.length
            ? 'Every object on this floor is shown where players will see it. Click or drag to move this one (the bottom of it sits where you let go); arrow keys nudge it.'
            : 'Click or drag in the room to move it (the bottom of the object sits where you let go); arrow keys nudge it.'
        }
      >
        <Stack gap={10}>
          <div className={s.mapBar}>
            <Segmented<Moment>
              label="Show the room"
              value={moment}
              onChange={setMoment}
              options={[
                { value: 'before', label: 'Before', icon: <Eye size={14} /> },
                { value: 'after', label: 'After (all solved)', icon: <Sparkles size={14} /> },
              ]}
            />
            {draftsHere && <Switch size="sm" checked={drafts} onCheckedChange={setDrafts} label="Show drafts" />}
          </div>
          <RoomMap
            style={floor.style}
            objects={mapObjects}
            doorOpen={moment === 'after'}
            highlightId={hover}
            onMove={move}
            label={`${floor.name}, ${moment === 'after' ? 'after everything is solved' : 'as players find it'}`}
          />
          <div className={s.note}>
            {moment === 'after'
              ? 'The room once every challenge here is solved: opened things are open, removed things leave a trace (shown faintly here), and the door’s unlocked.'
              : 'The room as players first walk in.'}
            {!drafts && hiddenDrafts > 0 && ` ${hiddenDrafts} draft${hiddenDrafts === 1 ? '' : 's'} on this floor hidden.`}
          </div>
          {warnings.map((w) => (
            <Warning key={`${w.kind}-${w.other.item.id}`} w={w} pin={pinOf.get(w.other.item.id)} me={me.label} />
          ))}
          {others.length > 0 && (
            <div className={s.roomList}>
              <div className={s.roomListHead}>Also in this room</div>
              {others.map((o) => (
                <div
                  key={o.item.id}
                  className={[s.roomRow, hover === o.item.id && s.on].filter(Boolean).join(' ')}
                  onPointerEnter={() => setHover(o.item.id)}
                  onPointerLeave={() => setHover((h) => (h === o.item.id ? null : h))}
                  onFocus={() => setHover(o.item.id)}
                  onBlur={() => setHover((h) => (h === o.item.id ? null : h))}
                >
                  <span className={s.mapPin}>{pinOf.get(o.item.id)}</span>
                  <span className={s.roomRowArt}>
                    <ObjectArt kind={o.kind} />
                  </span>
                  <span className={s.roomRowText}>
                    <b>{o.label}</b>
                    <span>
                      {o.item.title || 'Untitled'}
                      {o.afterSolve !== 'stay' && ` · ${o.afterSolve === 'open' ? 'opens' : 'removed'} when solved`}
                    </span>
                  </span>
                  {!o.item.live && <Badge>Draft</Badge>}
                  {onOpenStage && (
                    <Button size="sm" variant="ghost" icon={<ExternalLink size={14} />} onClick={() => onOpenStage(o.item.id)} aria-label={`Open “${o.item.title}”`}>
                      Open
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Stack>
      </Field>
      {(p.x != null || p.y != null) && (
        <div>
          <Button size="sm" variant="ghost" onClick={() => set({ x: undefined, y: undefined })}>
            Let the room arrange it
          </Button>
        </div>
      )}
    </Stack>
  );
}

/** One heads-up about this object's spot. */
function Warning({ w, pin, me }: { w: RoomWarning; pin?: number; me: string }) {
  const other = `${w.other.label}${pin != null ? ` (${pin})` : ''}`;
  const text =
    w.kind === 'shared'
      ? `${me} and ${other} are set to the same spot, so players will see one of them shifted to the side. Drag one somewhere of its own.`
      : w.behind === 'this'
        ? `${other} stands in front of most of this one (${me}), so players may struggle to tap it.`
        : `This one (${me}) stands in front of most of ${other}, so players may struggle to tap that one.`;
  return (
    <div className={s.warn} role="status">
      <TriangleAlert size={16} aria-hidden />
      <span>{text}</span>
    </div>
  );
}
