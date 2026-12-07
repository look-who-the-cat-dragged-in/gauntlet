import type { PointerEvent } from 'react';
import { Button, Field, Input, Stack } from '../../ui';
import type { PlacementEditorProps } from '../types';
import type { EscapeConfig, EscapePlacement as P, ObjectKind } from './types';
import { floorConfig } from './layout';
import { OBJECTS, ObjectArt, objectInfo } from './objects';
import { Room } from './Room';
import s from './escape.module.css';

/** Control panel: which object hides this stage, what it says, and where it stands. */
export default function EscapePlacement({ config, value, onChange, stageTitle, section }: PlacementEditorProps<EscapeConfig>) {
  const p = value as P;
  const set = (patch: Partial<P>) => onChange({ ...p, ...patch });
  const kind: ObjectKind = p.object ?? 'safe';
  const info = objectInfo(kind);
  const floor = floorConfig(config, section ?? 0);
  const place = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const round = (v: number) => Math.round(Math.max(0.03, Math.min(0.99, v)) * 1000) / 1000;
    set({ x: round((e.clientX - r.left) / r.width), y: round((e.clientY - r.top) / r.height) });
  };
  return (
    <Stack gap={14}>
      <div className={s.note}>
        {section == null ? 'Drafts don’t have a floor yet.' : `On ${floor.name} (floor ${section === 0 ? 'G' : section}). Checkpoints on the Stages page decide the floor.`}
      </div>
      <Field label="Object">
        <div className={s.objectGrid}>
          {OBJECTS.map((o) => (
            <button key={o.id} type="button" className={[s.objectPick, o.id === kind && s.on].filter(Boolean).join(' ')} onClick={() => set({ object: o.id })} title={o.label}>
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
      <Field label="Where it stands" hint="Click in the room to move it (the bottom of the object sits where you click).">
        <div className={s.picker} onPointerDown={place}>
          <Room style={floor.style} doorOpen={false} />
          <div className={s.pickObj} style={{ left: `${(p.x ?? 0.4) * 100}%`, top: `${(p.y ?? 0.9) * 100}%`, width: `${info.w}%` }}>
            <ObjectArt kind={kind} />
          </div>
        </div>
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
