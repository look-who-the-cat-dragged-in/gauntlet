import { mediaUrl } from '../../lib/backend';
import { Avatar } from '../../themes/avatar/Avatar';
import type { MatchCard } from './index';
import s from './match.module.css';

/** One card's face: avatar or photo, label and its little hint. */
export function CardFace({ c, small = false }: { c: MatchCard; small?: boolean }) {
  return (
    <span className={[s.face, small && s.small].filter(Boolean).join(' ')}>
      {c.look ? (
        <span className={s.art}>
          <Avatar look={c.look} size={small ? 30 : 46} bust />
        </span>
      ) : c.image?.path ? (
        <img className={s.art} src={mediaUrl(c.image.thumb ?? c.image.path)} alt="" loading="lazy" />
      ) : null}
      <span className={s.words}>
        <b>{c.label}</b>
        {!small && c.note && <small>{c.note}</small>}
      </span>
    </span>
  );
}
