import { mediaUrl } from '../../lib/backend';
import { Field, Input, Row, Select, Stack } from '../../ui';
import { Avatar } from '../avatar/Avatar';
import type { PlacementEditorProps } from '../types';
import type { IslandConfig, IslandPlacement as P } from './types';
import { BuildArt } from './builds';
import { BUILDS } from './defaults';
import s from './editor.module.css';

/** Control panel: which resident asks for this stage, what they say, and what it builds. */
export default function IslandPlacement({ config, value, onChange, stageTitle }: PlacementEditorProps<IslandConfig>) {
  const p = value as P;
  const set = (patch: Partial<P>) => onChange({ ...p, ...patch });
  const residents = config.residents ?? [];
  const who = residents.find((r) => r.id === p.residentId);
  return (
    <Stack gap={14}>
      <div className={s.placeRow}>
        <div className={s.placeAvatar}>{who ? <Avatar look={who.look} photo={who.photo?.path ? mediaUrl(who.photo.path) : null} size={72} pose="wave" /> : <span>📌</span>}</div>
        <Field label="Who asks for it" hint="Nobody → it goes on the island’s notice board.">
          <Select value={p.residentId ?? ''} onChange={(e) => set({ residentId: e.target.value || undefined })}>
            <option value="">Nobody (notice board)</option>
            {residents.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="What they say" hint="When a player walks up to them. Inside jokes welcome.">
        <Input value={p.request ?? ''} onChange={(e) => set({ request: e.target.value })} placeholder={`I need help with “${stageTitle}” — would you?`} />
      </Field>
      <Field label="What they say once it’s solved">
        <Input value={p.thanks ?? ''} onChange={(e) => set({ thanks: e.target.value })} placeholder="You’re the best! I’m telling everyone." />
      </Field>
      <Row>
        <Field label="Builds on the island when solved">
          <Select value={p.build ?? ''} onChange={(e) => set({ build: (e.target.value || '') as P['build'] })}>
            <option value="">Nothing</option>
            {BUILDS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </Select>
        </Field>
        {p.build ? (
          <div className={s.buildPreview}>
            <BuildArt kind={p.build} size={64} />
          </div>
        ) : null}
      </Row>
    </Stack>
  );
}
