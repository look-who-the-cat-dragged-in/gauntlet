import * as M from '@radix-ui/react-dropdown-menu';
import type { ReactNode } from 'react';
import s from './Overlay.module.css';

export type MenuEntry =
  | { label: ReactNode; icon?: ReactNode; onSelect: () => void; danger?: boolean; disabled?: boolean; shortcut?: string }
  | { separator: true }
  | { heading: ReactNode };

export function Menu({
  trigger,
  items,
  align = 'end',
}: {
  trigger: ReactNode;
  items: (MenuEntry | false | null | undefined)[];
  align?: 'start' | 'center' | 'end';
}) {
  return (
    <M.Root modal={false}>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content className={s.menu} align={align} sideOffset={6} collisionPadding={8}>
          {items.filter(Boolean).map((item, i) => {
            const it = item as MenuEntry;
            if ('separator' in it) return <M.Separator key={i} className={s.separator} />;
            if ('heading' in it)
              return (
                <M.Label key={i} className={s.menuLabel}>
                  {it.heading}
                </M.Label>
              );
            return (
              <M.Item
                key={i}
                className={[s.item, it.danger && s.itemDanger].filter(Boolean).join(' ')}
                disabled={it.disabled}
                onSelect={it.onSelect}
              >
                {it.icon}
                {it.label}
                {it.shortcut && <span className={s.shortcut}>{it.shortcut}</span>}
              </M.Item>
            );
          })}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
