/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  PLUGIN SDK
 * ─────────────────────────────────────────────────────────────────────────────
 * The one import for plugin components (Player.tsx, Editor.tsx, a style's
 * Board/Banner/editors). Everything here is stable API: core code may move
 * around underneath, but these names keep working.
 *
 *   import { AnswerBox, Button, Callout, useCooldown, type PlayerStageProps } from '../../sdk';
 *
 * Heavier kits have their own entry points so they only load when used:
 *   '../../sdk/map'     Leaflet map + geo maths
 *   '../../sdk/avatar'  SVG avatars, the avatar builder and look helpers
 *
 * A plugin's index.ts should import from '../../sdk/define' instead.
 */

/* ---- contract (types + define helpers) ---- */
export * from './define';

/* ---- UI kit: buttons, fields, dialogs, cards, feedback ---- */
export * from '../ui';

/* ---- editor kit: fields for stage editors ---- */
export {
  AttemptLimitField,
  Callout,
  ChipsInput,
  DocumentField,
  editorStyles,
  ImageListEditor,
  MarkdownField,
  Stat,
  Stats,
  type DocumentRef,
} from '../stages/shared/EditorKit';

/* ---- player kit: pieces most stages reuse ---- */
export { AnswerBox } from '../stages/shared/AnswerBox';
export { Gallery } from '../stages/shared/Gallery';
export { newId, shuffled, useCooldown, useRaf } from '../stages/shared/play';
/** CSS module with shared game styles (boards, tiles, timers). */
export { default as gameStyles } from '../stages/shared/games.module.css';

/* ---- media ---- */
export { mediaUrl } from '../lib/backend';

/* ---- small helpers ---- */
export { fmtAgo, fmtClock, fmtDate, fmtDuration, fmtInt, initials, plural } from '../lib/format';
export { useLatest, useMediaQuery, useNow, usePageVisible, useServerOffset } from '../lib/hooks';
export { shouldIgnoreKey } from '../lib/keys';
export { hash31, hashRand } from '../lib/prng';
