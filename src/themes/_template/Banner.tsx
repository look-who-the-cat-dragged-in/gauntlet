import type { ThemeBannerProps } from '../../sdk';
import type { SkeletonConfig, SkeletonPlacement } from './types';

/** Shown above a challenge while it's open. Return null to show nothing. */
export default function SkeletonBanner({ placement, config }: ThemeBannerProps<SkeletonConfig>) {
  const note = (placement as SkeletonPlacement).note?.trim();
  if (!note) return null;
  return <div style={{ padding: '8px 12px', borderLeft: `4px solid ${config.pinColour}`, background: 'var(--surface-2)', borderRadius: 8 }}>📌 {note}</div>;
}
