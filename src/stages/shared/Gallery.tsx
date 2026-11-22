import { Maximize2 } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { mediaUrl } from '../../lib/backend';
import { Lightbox } from '../../ui';
import type { MediaItem } from './media';
import s from './stage.module.css';

export function Gallery({ images }: { images: MediaItem[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!images?.length) return null;
  const single = images.length === 1;
  return (
    <>
      <div className={[s.gallery, single && s.single].filter(Boolean).join(' ')}>
        {images.map((img, i) => (
          <button
            key={img.path}
            className={s.shot}
            style={img.w && img.h ? ({ '--ratio': single ? `${img.w} / ${img.h}` : '4 / 3' } as CSSProperties) : undefined}
            onClick={() => setOpen(i)}
            aria-label={`Open photo ${i + 1}${img.caption ? `: ${img.caption}` : ''}`}
          >
            <img src={mediaUrl(img.thumb && !single ? img.thumb : img.path)} alt={img.caption ?? `Photo ${i + 1}`} loading="lazy" decoding="async" />
            <span className={s.shotLabel}>
              <Maximize2 />
              {img.caption || `Photo ${i + 1}`}
            </span>
          </button>
        ))}
      </div>
      {open != null && (
        <Lightbox
          images={images.map((img, i) => ({ src: mediaUrl(img.path), caption: img.caption || `Photo ${i + 1}` }))}
          index={open}
          onIndexChange={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
