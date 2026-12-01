import { DoorClosed } from 'lucide-react';
import { lazy } from 'react';
import type { EscapeConfig, EscapePlacement, ThemeModule } from '../types';
import { objectInfo } from './objects';

export function defaultEscapeConfig(): EscapeConfig {
  return {
    buildingName: 'The Locked House',
    exitLabel: 'the front door',
    floors: [
      { id: 'f0', name: 'The Lobby', intro: 'The door slams behind you. Click on anything that looks suspicious.', style: 'lobby' },
      { id: 'f1', name: 'The Study', intro: 'Up the creaky stairs. Someone left in a hurry.', style: 'library' },
      { id: 'f2', name: 'The Lab', intro: 'Beakers. Blinking lights. A suspicious amount of coffee.', style: 'lab' },
      { id: 'f3', name: 'The Attic', intro: 'Last floor. The way out is up here somewhere.', style: 'attic' },
    ],
  };
}

/**
 * Escape room — a building, one floor per section (checkpoints on the Stages
 * page start a new floor). Each challenge is an object in the room. Clear a
 * room and the door opens to the next floor.
 */
const escape: ThemeModule<EscapeConfig> = {
  id: 'escape',
  label: 'Escape room',
  description: 'A locked building, one floor per section. Every challenge hides inside an object — click it, solve it, and clear the room to unlock the stairs.',
  icon: DoorClosed,
  hue: 280,
  boardOnly: true,
  defaultConfig: defaultEscapeConfig,
  Board: lazy(() => import('./EscapeBoard')),
  Banner: lazy(() => import('./EscapeBanner')),
  ConfigEditor: lazy(() => import('./EscapeEditor')),
  PlacementEditor: lazy(() => import('./EscapePlacement')),
  describePlacement(config, p: EscapePlacement, section) {
    const floor = section == null ? null : config.floors?.[section]?.name || (section === 0 ? 'Ground floor' : `Floor ${section}`);
    const what = p.label?.trim() || (p.object ? objectInfo(p.object).label : null);
    return [floor, what].filter(Boolean).join(' · ') || null;
  },
};
export default escape;
