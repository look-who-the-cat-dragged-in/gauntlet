import type { ThemeBannerProps } from '../types';
import type { EscapeConfig, EscapePlacement } from './types';
import { ObjectArt, objectInfo } from './objects';
import s from './escape.module.css';

/** Above a challenge: the object it came from, and what was written on it. */
export default function EscapeBanner({ placement }: ThemeBannerProps<EscapeConfig>) {
  const p = placement as EscapePlacement;
  if (!p.object && !p.label && !p.prompt) return null;
  const info = objectInfo(p.object);
  return (
    <div className={s.banner}>
      <span className={s.bannerArt}>
        <ObjectArt kind={info.id} />
      </span>
      <div>
        <b>{p.label?.trim() || info.label}</b>
        {p.prompt?.trim() && <span> — {p.prompt.trim()}</span>}
      </div>
    </div>
  );
}
