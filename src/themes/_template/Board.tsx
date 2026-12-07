import { Button, type ThemeBoardProps } from '../../sdk';
import type { SkeletonConfig, SkeletonPlacement } from './types';

/**
 * Replaces the default board. `board.items` are the challenges open to the
 * team right now (current section only); call `onOpen(id)` to open one.
 * Everything here is presentation — solving happens in the stage.
 */
export default function SkeletonBoard({ board, title, config, onOpen }: ThemeBoardProps<SkeletonConfig>) {
  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: 24 }}>
      <h1 style={{ fontFamily: 'var(--font-serif)' }}>{config.boardName || title}</h1>
      <p style={{ color: 'var(--text-3)' }}>
        {board.solved} solved{board.total != null ? ` of ${board.total}` : ''}
      </p>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
        {board.items.map((item) => {
          const p = item.placement as SkeletonPlacement;
          return (
            <div key={item.id} style={{ padding: 14, borderRadius: 12, background: 'var(--surface)', borderTop: `4px solid ${config.pinColour}` }}>
              <b>{item.title}</b>
              {p.note && <p style={{ fontSize: 13, color: 'var(--text-3)' }}>{p.note}</p>}
              <Button size="sm" variant={item.solved ? 'ghost' : 'primary'} onClick={() => onOpen(item.id)}>
                {item.solved ? `Solved by ${item.solvedByMe ? 'you' : item.solvedBy}` : 'Open'}
              </Button>
            </div>
          );
        })}
      </div>
    </main>
  );
}
