import { Dices } from 'lucide-react';
import { mediaUrl } from '../../lib/backend';
import { ImageListEditor } from '../../stages/shared/EditorKit';
import type { MediaItem } from '../../stages/shared/media';
import { Button, Field, Row, Select, Stack, Switch } from '../../ui';
import { Avatar } from './Avatar';
import {
  ACCESSORIES,
  BROW_STYLES,
  CLOTH_COLORS,
  EYE_COLORS,
  EYE_STYLES,
  FACIAL_HAIR,
  HAIR_COLORS,
  HAIR_STYLES,
  HEADS,
  MOUTH_STYLES,
  normalizeLook,
  OUTFITS,
  randomLook,
  SKIN_TONES,
  type AvatarLook,
} from './look';
import s from './builder.module.css';

/**
 * Control-panel builder for one resident's look: pick parts from lists,
 * colours from swatches (or any hex), or drop a photo in to use as the face.
 */
export function AvatarBuilder({
  value,
  onChange,
  photo,
  onPhoto,
}: {
  value: AvatarLook;
  onChange: (next: AvatarLook) => void;
  photo?: MediaItem | null;
  onPhoto?: (next: MediaItem | null) => void;
}) {
  const l = normalizeLook(value);
  const set = (patch: Partial<AvatarLook>) => onChange({ ...l, ...patch });
  const pick = <K extends keyof AvatarLook>(key: K, label: string, options: readonly string[]) => (
    <Field label={label}>
      <Select value={String(l[key])} onChange={(e) => set({ [key]: e.target.value } as Partial<AvatarLook>)}>
        {options.map((o) => (
          <option key={o} value={o}>
            {o.replace(/-/g, ' ')}
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <div className={s.builder}>
      <div className={s.preview}>
        <Avatar look={l} photo={photo?.path ? mediaUrl(photo.path) : null} size={132} />
        <Button size="sm" variant="ghost" icon={<Dices />} onClick={() => onChange(randomLook(Math.floor(Math.random() * 1e9)))}>
          Surprise me
        </Button>
      </div>
      <Stack gap={12}>
        <Row min={120}>
          {pick('head', 'Head', HEADS)}
          {pick('hair', 'Hair', HAIR_STYLES)}
          {pick('eyes', 'Eyes', EYE_STYLES)}
          {pick('brows', 'Brows', BROW_STYLES)}
          {pick('mouth', 'Mouth', MOUTH_STYLES)}
          {pick('facialHair', 'Facial hair', FACIAL_HAIR)}
          {pick('outfit', 'Outfit', OUTFITS)}
          {pick('accessory', 'Accessory', ACCESSORIES)}
        </Row>
        <Swatches label="Skin" value={l.skin} options={SKIN_TONES} onChange={(skin) => set({ skin })} />
        <Swatches label="Hair colour" value={l.hairColor} options={HAIR_COLORS} onChange={(hairColor) => set({ hairColor })} />
        <Swatches label="Eye colour" value={l.eyeColor} options={EYE_COLORS} onChange={(eyeColor) => set({ eyeColor })} />
        <Swatches label="Outfit" value={l.shirt} options={CLOTH_COLORS} onChange={(shirt) => set({ shirt })} />
        <Swatches label="Outfit trim" value={l.trim} options={CLOTH_COLORS} onChange={(trim) => set({ trim })} />
        <Swatches label="Accessory colour" value={l.accessoryColor} options={CLOTH_COLORS} onChange={(accessoryColor) => set({ accessoryColor })} />
        <Row min={160}>
          <Field label={`Height · ${Math.round(l.height * 100)}%`}>
            <input type="range" min={85} max={115} value={Math.round(l.height * 100)} onChange={(e) => set({ height: Number(e.target.value) / 100 })} />
          </Field>
          <Switch checked={l.blush} onCheckedChange={(blush) => set({ blush })} label="Rosy cheeks" />
        </Row>
        {onPhoto && (
          <Field label="Photo face (optional)" hint="A photo replaces the drawn face, cropped to the head shape. Hair and accessories still go on top — pick “bald” and no accessory for a plain photo.">
            <ImageListEditor images={photo?.path ? [photo] : []} onChange={(imgs) => onPhoto(imgs[imgs.length - 1] ?? null)} max={2} captions={false} />
          </Field>
        )}
      </Stack>
    </div>
  );
}

function Swatches({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <div className={s.swatches}>
        {options.map((c) => (
          <button key={c} type="button" className={[s.swatch, c.toLowerCase() === value.toLowerCase() && s.on].filter(Boolean).join(' ')} style={{ background: c }} onClick={() => onChange(c)} aria-label={`${label} ${c}`} />
        ))}
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#888888'} onChange={(e) => onChange(e.target.value)} aria-label={`${label}: any colour`} className={s.picker} />
      </div>
    </Field>
  );
}
