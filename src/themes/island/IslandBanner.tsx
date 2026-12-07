import { mediaUrl } from '../../lib/backend';
import { Avatar } from '../avatar/Avatar';
import type { ThemeBannerProps } from '../types';
import type { IslandConfig, IslandPlacement } from './types';
import s from './island.module.css';

/** Above a challenge: the resident who asked for it, repeating their request. */
export default function IslandBanner({ config, placement }: ThemeBannerProps<IslandConfig>) {
  const p = placement as IslandPlacement;
  const who = config.residents?.find((r) => r.id === p.residentId);
  if (!who) return null;
  return (
    <div className={s.banner}>
      <Avatar look={who.look} photo={who.photo?.path ? mediaUrl(who.photo.path) : null} size={44} bust />
      <div>
        <b>{who.name}</b>
        {p.request?.trim() && <span> — “{p.request.trim()}”</span>}
      </div>
    </div>
  );
}
