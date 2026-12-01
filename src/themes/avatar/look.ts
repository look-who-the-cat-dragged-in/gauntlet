/**
 * Avatar "looks": the parts a little island resident is built from.
 *
 * Deliberately simple and original — a big round head on a small body, in
 * the general chibi style lots of life-sim games share — so you can build
 * anyone you like out of parts, and a photo can stand in for the face.
 * Everything here is plain data so it can live in a puzzle's theme config
 * (and therefore in the database) and be rendered anywhere by <Avatar>.
 */
import { hash31 } from '../../lib/prng';

export const HAIR_STYLES = ['short', 'spiky', 'long', 'bob', 'bun', 'ponytail', 'curly', 'mohawk', 'swoop', 'buzz', 'bald', 'pigtails'] as const;
export const EYE_STYLES = ['dot', 'happy', 'sleepy', 'wide', 'wink', 'shades', 'lashes'] as const;
export const BROW_STYLES = ['none', 'flat', 'arched', 'angry', 'worried', 'bushy'] as const;
export const MOUTH_STYLES = ['smile', 'grin', 'flat', 'open', 'smirk', 'o', 'teeth'] as const;
export const FACIAL_HAIR = ['none', 'mustache', 'beard', 'stubble', 'goatee', 'handlebar'] as const;
export const OUTFITS = ['tee', 'hoodie', 'suit', 'dress', 'overalls', 'cape', 'tank', 'sweater'] as const;
export const ACCESSORIES = ['none', 'glasses', 'round-glasses', 'cap', 'beanie', 'crown', 'headband', 'bow', 'earrings', 'tophat', 'flower', 'headphones'] as const;
export const HEADS = ['round', 'oval', 'square', 'heart'] as const;

export type HairStyle = (typeof HAIR_STYLES)[number];
export type EyeStyle = (typeof EYE_STYLES)[number];
export type BrowStyle = (typeof BROW_STYLES)[number];
export type MouthStyle = (typeof MOUTH_STYLES)[number];
export type FacialHair = (typeof FACIAL_HAIR)[number];
export type Outfit = (typeof OUTFITS)[number];
export type Accessory = (typeof ACCESSORIES)[number];
export type HeadShape = (typeof HEADS)[number];

export interface AvatarLook {
  head: HeadShape;
  skin: string;
  hair: HairStyle;
  hairColor: string;
  eyes: EyeStyle;
  eyeColor: string;
  brows: BrowStyle;
  mouth: MouthStyle;
  facialHair: FacialHair;
  outfit: Outfit;
  shirt: string;
  /** Second outfit colour (hoodie strings, overall straps, cape lining…). */
  trim: string;
  accessory: Accessory;
  accessoryColor: string;
  /** Rosy cheeks. */
  blush: boolean;
  /** 0.85 – 1.15, how tall they stand. */
  height: number;
}

/** Palettes offered by the builder (any hex works, these are just quick picks). */
export const SKIN_TONES = ['#ffe0c7', '#f9cfa8', '#eab38a', '#d39a6a', '#b07a4f', '#8a5a37', '#62402a', '#45291a', '#c9f0d8', '#d9d2ff'];
export const HAIR_COLORS = ['#1f1a17', '#4a2f1f', '#7a4b2a', '#b5763c', '#e3b25a', '#f2dfa0', '#c9c9c9', '#ffffff', '#b8322d', '#e46aa6', '#5b6ee1', '#3fa66b'];
export const CLOTH_COLORS = ['#e4572e', '#f3a712', '#ffd23f', '#29bf12', '#17bebb', '#2e86de', '#5f27cd', '#c44569', '#222f3e', '#f5f6fa', '#8395a7', '#6ab04c'];
export const EYE_COLORS = ['#2d1f16', '#3b6ea5', '#3f8f5a', '#7a5230', '#6c6c6c'];

export const DEFAULT_LOOK: AvatarLook = {
  head: 'round',
  skin: SKIN_TONES[1],
  hair: 'short',
  hairColor: HAIR_COLORS[1],
  eyes: 'dot',
  eyeColor: EYE_COLORS[0],
  brows: 'flat',
  mouth: 'smile',
  facialHair: 'none',
  outfit: 'tee',
  shirt: CLOTH_COLORS[5],
  trim: CLOTH_COLORS[9],
  accessory: 'none',
  accessoryColor: CLOTH_COLORS[8],
  blush: true,
  height: 1,
};

/** Fill in anything missing (looks saved by older versions, hand-edited JSON…). */
export function normalizeLook(look: Partial<AvatarLook> | null | undefined): AvatarLook {
  const l = { ...DEFAULT_LOOK, ...(look ?? {}) };
  const pick = <T extends string>(v: string, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
  return {
    ...l,
    head: pick(l.head, HEADS, 'round'),
    hair: pick(l.hair, HAIR_STYLES, 'short'),
    eyes: pick(l.eyes, EYE_STYLES, 'dot'),
    brows: pick(l.brows, BROW_STYLES, 'flat'),
    mouth: pick(l.mouth, MOUTH_STYLES, 'smile'),
    facialHair: pick(l.facialHair, FACIAL_HAIR, 'none'),
    outfit: pick(l.outfit, OUTFITS, 'tee'),
    accessory: pick(l.accessory, ACCESSORIES, 'none'),
    height: Math.min(1.15, Math.max(0.85, Number(l.height) || 1)),
  };
}

/**
 * A random look from a seed — used for background extras (the lineup game,
 * commuters in the seat finder). Same seed, same person, every time.
 */
export function randomLook(seed: number): AvatarLook {
  let s = hash31(seed);
  const next = () => (s = hash31(s + 7919));
  const of = <T,>(list: readonly T[]) => list[next() % list.length];
  const hair = of(HAIR_STYLES);
  return {
    head: of(HEADS),
    skin: of(SKIN_TONES.slice(0, 8)),
    hair,
    hairColor: of(HAIR_COLORS),
    eyes: of(['dot', 'dot', 'happy', 'wide', 'sleepy', 'lashes'] as const),
    eyeColor: of(EYE_COLORS),
    brows: of(BROW_STYLES),
    mouth: of(['smile', 'smile', 'flat', 'grin', 'smirk', 'o'] as const),
    facialHair: next() % 4 === 0 ? of(FACIAL_HAIR) : 'none',
    outfit: of(OUTFITS),
    shirt: of(CLOTH_COLORS),
    trim: of(CLOTH_COLORS),
    accessory: next() % 3 === 0 ? of(ACCESSORIES) : 'none',
    accessoryColor: of(CLOTH_COLORS),
    blush: next() % 2 === 0,
    height: 0.9 + (next() % 21) / 100,
  };
}
