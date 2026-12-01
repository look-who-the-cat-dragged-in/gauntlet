import type { BuildKind, IslandConfig, Resident } from '../types';
import { DEFAULT_LOOK, type AvatarLook } from '../avatar/look';

/**
 * A starter island: a handful of original residents to replace with your own
 * (the control panel's resident builder makes anyone you like out of parts,
 * or puts a photo on their face). Names and looks here are placeholders.
 */
const look = (patch: Partial<AvatarLook>): AvatarLook => ({ ...DEFAULT_LOOK, ...patch });

export const STARTER_RESIDENTS: Resident[] = [
  {
    id: 'mayor',
    name: 'Mayor Waddles',
    look: look({ hair: 'bald', facialHair: 'handlebar', hairColor: '#c9c9c9', outfit: 'suit', shirt: '#222f3e', trim: '#c44569', accessory: 'tophat', accessoryColor: '#c44569', skin: '#f9cfa8', height: 0.92 }),
    chatter: 'As mayor, I hereby declare today… a day. Carry on.',
  },
  {
    id: 'doris',
    name: 'Doris',
    look: look({ hair: 'bun', hairColor: '#f2dfa0', eyes: 'lashes', outfit: 'sweater', shirt: '#c44569', trim: '#ffd23f', accessory: 'round-glasses', accessoryColor: '#8a5a37', skin: '#ffe0c7' }),
    chatter: 'I knitted the fog this morning. You’re welcome.',
  },
  {
    id: 'gus',
    name: 'Gus',
    look: look({ hair: 'buzz', hairColor: '#1f1a17', facialHair: 'beard', outfit: 'overalls', shirt: '#e4572e', trim: '#2e86de', skin: '#b07a4f', height: 1.1 }),
    chatter: 'Some say I’m the strongest man on the island. I say it too.',
  },
  {
    id: 'pepper',
    name: 'Pepper',
    look: look({ hair: 'pigtails', hairColor: '#e46aa6', eyes: 'wide', mouth: 'grin', outfit: 'dress', shirt: '#17bebb', accessory: 'bow', accessoryColor: '#ffd23f', skin: '#eab38a', height: 0.88 }),
    chatter: 'I found a shell that looks like a smaller shell!',
  },
  {
    id: 'reggie',
    name: 'Sir Reginald',
    look: look({ hair: 'swoop', hairColor: '#7a4b2a', brows: 'arched', mouth: 'smirk', outfit: 'cape', shirt: '#5f27cd', trim: '#ffd23f', accessory: 'crown', skin: '#d39a6a' }),
    chatter: 'A knight never asks for help. A knight “delegates”.',
  },
  {
    id: 'luna',
    name: 'Luna',
    look: look({ hair: 'long', hairColor: '#5b6ee1', eyes: 'sleepy', outfit: 'hoodie', shirt: '#222f3e', trim: '#f5f6fa', accessory: 'headphones', accessoryColor: '#17bebb', skin: '#62402a' }),
    chatter: 'Shh. I’m listening to the ocean’s new album.',
  },
  {
    id: 'biscuit',
    name: 'Biscuit',
    look: look({ hair: 'curly', hairColor: '#b5763c', eyes: 'happy', mouth: 'grin', outfit: 'tee', shirt: '#ffd23f', accessory: 'cap', accessoryColor: '#29bf12', skin: '#f9cfa8', height: 0.95 }),
    chatter: 'I’ve named every crab on this beach. That one’s Kevin.',
  },
  {
    id: 'crumpet',
    name: 'Captain Crumpet',
    look: look({ hair: 'short', hairColor: '#f5f6fa', facialHair: 'beard', brows: 'bushy', outfit: 'sweater', shirt: '#2e86de', trim: '#f5f6fa', accessory: 'beanie', accessoryColor: '#222f3e', skin: '#eab38a' }),
    chatter: 'Back in my day the sea was twice as wet.',
  },
];

export const DEFAULT_CHATTER = [
  'Lovely weather for standing in one spot!',
  'Have you tried the coconut? It’s a coconut.',
  'I had a dream I was a slightly different person.',
  'If you see a duck, don’t make eye contact.',
  'I’m practising my small talk. How was that?',
];

export function defaultIslandConfig(): IslandConfig {
  return {
    islandName: 'Happy Island',
    residents: STARTER_RESIDENTS.map((r) => ({ ...r, look: { ...r.look } })),
    meterLabel: 'Island happiness',
    chatter: DEFAULT_CHATTER.slice(),
    sky: 'day',
    noticeBoardTitle: 'Notice board',
  };
}

/** Things that can be built when a resident's challenge is solved. */
export const BUILDS: { id: BuildKind; label: string }[] = [
  { id: 'house', label: 'A cosy house' },
  { id: 'tree', label: 'A big tree' },
  { id: 'fountain', label: 'A fountain' },
  { id: 'lighthouse', label: 'A lighthouse' },
  { id: 'garden', label: 'A flower garden' },
  { id: 'statue', label: 'A statue' },
  { id: 'bench', label: 'A park bench' },
  { id: 'windmill', label: 'A windmill' },
  { id: 'campfire', label: 'A campfire' },
  { id: 'pier', label: 'A pier' },
  { id: 'hottub', label: 'A hot tub' },
  { id: 'ferris', label: 'A Ferris wheel' },
  { id: 'flag', label: 'A flag' },
  { id: 'rocket', label: 'A rocket (?!)' },
];
