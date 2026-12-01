import { LayoutGrid } from 'lucide-react';
import type { ThemeModule } from '../types';

/** Classic — the original Gauntlet look: a board of challenge cards (or one stage at a time in path mode). */
const classic: ThemeModule<Record<string, never>> = {
  id: 'classic',
  label: 'Classic',
  description: 'The original Gauntlet: a clean board of challenge cards (or one stage at a time in path mode).',
  icon: LayoutGrid,
  hue: 30,
  defaultConfig: () => ({}),
};
export default classic;
