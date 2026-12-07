import { LayoutGrid } from 'lucide-react';
import { defineTheme } from '../../sdk/define';
import { starters } from './starters';

/**
 * Classic — the default style: a clean board of challenge cards, or one
 * stage at a time in path mode. It has no config, no banner and no board of
 * its own (the host's default board is used). Every puzzle falls back to
 * this style if its own style isn't installed, so keep it plain.
 */
export default defineTheme<Record<string, never>>({
  id: 'classic',
  label: 'Classic',
  description: 'A clean board of challenge cards, or one stage at a time in path mode. No decoration — the challenges are the show.',
  icon: LayoutGrid,
  hue: 30,
  order: 0,
  version: '1.0.0',
  author: 'Built-in',
  defaultConfig: () => ({}),
  starters,
});
