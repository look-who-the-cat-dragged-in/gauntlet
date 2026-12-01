import { Brush, Eraser, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { mediaUrl } from '../../lib/backend';
import { Button, CardSection, Field, IconButton, Input, Row, Segmented, Stack } from '../../ui';
import { AttemptLimitField, Callout, ImageListEditor } from '../shared/EditorKit';
import { newId } from '../shared/play';
import type { EditorProps } from '../types';
import type { HotspotImage, HotspotPublic, HotspotSecret } from './index';
import { countOn, decode, encode, MASK_W, maskHeight, type Mask } from './mask';
import g from '../shared/games.module.css';
import s from './hotspot.module.css';

export default function HotspotEditor({ value, onChange }: EditorProps<HotspotPublic, HotspotSecret>) {
  const p = value.public;
  const images = p.images ?? [];
  const masks = value.secret.masks ?? {};
  const setImages = (next: HotspotImage[]) =>
    onChange({
      public: { ...p, images: next },
      secret: { ...value.secret, masks: Object.fromEntries(next.filter((x) => masks[x.id]).map((x) => [x.id, masks[x.id]])) },
    });
  const setMask = (id: string, m: Mask) => onChange({ ...value, secret: { ...value.secret, masks: { ...masks, [id]: m } } });

  return (
    <Stack>
      <CardSection title="Setup">
        <Row>
          <Field label="What they’re looking for" hint="Used in “Found …!”">
            <Input value={p.target} onChange={(e) => onChange({ ...value, public: { ...p, target: e.target.value } })} placeholder="Tung Tung Tung Sahur" />
          </Field>
          <AttemptLimitField value={value.secret.attemptsPerMinute} onChange={(attemptsPerMinute) => onChange({ ...value, secret: { ...value.secret, attemptsPerMinute } })} hint="Taps per minute, so they can’t just tap everywhere." />
        </Row>
      </CardSection>
      <CardSection title={`Pictures (${images.length})`} description="Upload each picture, then paint over the thing they have to find. Zoom in to paint something tiny.">
        <Stack gap={14}>
          {images.map((im, i) => (
            <div key={im.id} className={g.editItem}>
              <div className={g.editRow}>
                <Input value={im.prompt} onChange={(e) => setImages(images.map((x) => (x.id === im.id ? { ...x, prompt: e.target.value } : x)))} placeholder={`Picture ${i + 1}: a hint (optional)`} />
                <IconButton size="sm" label="Remove picture" variant="dangerGhost" icon={<Trash2 />} onClick={() => setImages(images.filter((x) => x.id !== im.id))} />
              </div>
              <Painter image={im} mask={masks[im.id]} onChange={(m) => setMask(im.id, m)} />
            </div>
          ))}
          <AddPicture onAdd={(im) => setImages([...images, im])} />
        </Stack>
      </CardSection>
    </Stack>
  );
}

function AddPicture({ onAdd }: { onAdd: (im: HotspotImage) => void }) {
  return (
    <div>
      <ImageListEditor
        images={[]}
        onChange={(imgs) => imgs.length && onAdd({ id: newId('h'), image: imgs[imgs.length - 1], prompt: '' })}
        max={10}
        captions={false}
      />
    </div>
  );
}

/** Paint the answer area over a picture: brush or eraser, with zoom. */
function Painter({ image, mask, onChange }: { image: HotspotImage; mask: Mask | undefined; onChange: (m: Mask) => void }) {
  const w = MASK_W;
  const h = maskHeight(image.image.w ?? 4, image.image.h ?? 3);
  const [cells, setCells] = useState(() => decode(mask?.w === w && mask?.h === h ? mask : null, w, h));
  const [mode, setMode] = useState<'paint' | 'erase'>('paint');
  const [brush, setBrush] = useState(3);
  const [zoom, setZoom] = useState(1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const painting = useRef(false);
  const latest = useRef(cells);
  latest.current = cells;

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 40, 80, 0.55)';
    for (let i = 0; i < cells.length; i++) if (cells[i]) ctx.fillRect(i % w, Math.floor(i / w), 1, 1);
  }, [cells, w, h]);

  const paint = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const cx = Math.floor(((e.clientX - r.left) / r.width) * w);
    const cy = Math.floor(((e.clientY - r.top) / r.height) * h);
    setCells((prev) => {
      const next = new Uint8Array(prev);
      latest.current = next;
      const rad = brush - 1;
      for (let dy = -rad; dy <= rad; dy++)
        for (let dx = -rad; dx <= rad; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= w || y >= h || dx * dx + dy * dy > rad * rad + rad) continue;
          next[y * w + x] = mode === 'paint' ? 1 : 0;
        }
      return next;
    });
  };
  const finish = () => {
    if (!painting.current) return;
    painting.current = false;
    onChange(encode(latest.current, w, h));
  };

  return (
    <Stack gap={8}>
      <div className={g.editRow} style={{ flexWrap: 'wrap' }}>
        <Segmented<'paint' | 'erase'>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'paint', label: 'Paint' },
            { value: 'erase', label: 'Erase' },
          ]}
        />
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
          {mode === 'paint' ? <Brush size={14} /> : <Eraser size={14} />} Brush
          <input type="range" min={1} max={12} value={brush} onChange={(e) => setBrush(Number(e.target.value))} />
        </label>
        <IconButton size="sm" label="Zoom out" icon={<ZoomOut />} onClick={() => setZoom((z) => Math.max(1, z / 1.5))} />
        <IconButton size="sm" label="Zoom in" icon={<ZoomIn />} onClick={() => setZoom((z) => Math.min(8, z * 1.5))} />
        <Button size="sm" variant="ghost" onClick={() => (setCells(new Uint8Array(w * h)), onChange(encode(new Uint8Array(w * h), w, h)))}>
          Clear
        </Button>
      </div>
      <div className={s.paintScroll}>
        <div className={s.paintBox} style={{ width: `${zoom * 100}%`, aspectRatio: `${w} / ${h}` }}>
          <img src={mediaUrl(image.image.path)} alt="" draggable={false} />
          <canvas
            ref={canvas}
            width={w}
            height={h}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              painting.current = true;
              paint(e);
            }}
            onPointerMove={(e) => painting.current && paint(e)}
            onPointerUp={finish}
            onPointerCancel={finish}
          />
        </div>
      </div>
      {countOn(cells) === 0 ? <Callout tone="warn">Nothing shaded yet — paint over the answer.</Callout> : <span className={g.muted}>{countOn(cells)} cells shaded. Taps within one cell of the shading count.</span>}
    </Stack>
  );
}

