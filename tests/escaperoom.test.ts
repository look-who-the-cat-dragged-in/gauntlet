/**
 * Escape-room theme: what happens to an object once it's solved (stay / open /
 * remove), the control panel's room map (every object on the floor, not just
 * the one being edited) and the layout rules both it and the player board use.
 * No database needed.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { placementNeighbours } from '../src/admin/sections';
import escape from '../src/themes/escape';
import { AFTER_SOLVE_OPTIONS } from '../src/themes/escape/AfterSolvePicker';
import { artState, coveredShare, lookOf, placeObjects } from '../src/themes/escape/layout';
import { OBJECTS, ObjectArt, removedText, type ObjectState } from '../src/themes/escape/objects';
import { CURRENT_ID, roomEntries, roomWarnings } from '../src/themes/escape/plan';
import { newlySolved } from '../src/themes/escape/useJustSolved';
import type { EscapePlacement, ObjectKind } from '../src/themes/escape/types';
import type { PlacementNeighbour } from '../src/themes/types';

const item = (id: string, placement: EscapePlacement = {}) => ({ id, placement });
const art = (kind: ObjectKind, state: ObjectState, ghost = false) => renderToStaticMarkup(createElement(ObjectArt, { kind, state, ghost }));

describe('placeObjects', () => {
  it('treats placements saved before this update as "leave in plain sight"', () => {
    const [o] = placeObjects([item('a', { object: 'safe', x: 0.4, y: 0.6 })]);
    expect(o.afterSolve).toBe('stay');
    expect([o.x, o.y]).toEqual([0.4, 0.6]);
    expect(o.pinned).toBe(true);
    expect(o.nudged).toBe(false);
  });

  it('keeps unknown afterSolve values safe', () => {
    const [o] = placeObjects([item('a', { afterSolve: 'explode' as never })]);
    expect(o.afterSolve).toBe('stay');
  });

  it('still hands out the same default kinds and spots to unplaced objects', () => {
    const out = placeObjects([item('a'), item('b'), item('c')]);
    expect(out.map((o) => o.kind)).toEqual(['safe', 'painting', 'bookshelf']);
    expect(out.map((o) => [o.x, o.y])).toEqual([
      [0.16, 0.9], // first floor spot
      [0.42, 0.42], // first wall spot (the painting hangs)
      [0.4, 0.94], // second floor spot
    ]);
    expect(out.every((o) => !o.pinned && !o.nudged)).toBe(true);
  });

  it('shifts an object aside when it was put on top of another, so both stay tappable', () => {
    const [a, b] = placeObjects([item('a', { object: 'chest', x: 0.5, y: 0.8 }), item('b', { object: 'crate', x: 0.51, y: 0.8 })]);
    expect(a.nudged).toBe(false);
    expect(b.nudged).toBe(true);
    expect(b.wantX).toBe(0.51);
    expect(Math.abs(b.x - a.x)).toBeGreaterThan(0.04);
    expect(b.y).toBe(0.8);
  });

  it('stacks nearer things in front, and wall things behind floor things', () => {
    const [back, front, wall] = placeObjects([
      item('back', { object: 'desk', x: 0.5, y: 0.7 }),
      item('front', { object: 'chest', x: 0.5, y: 0.95 }),
      item('wall', { object: 'painting', x: 0.5, y: 0.99 }),
    ]);
    expect(front.z).toBeGreaterThan(back.z);
    expect(wall.z).toBeLessThan(back.z);
  });
});

describe('solved looks', () => {
  it('maps each choice to the drawing players see', () => {
    expect(lookOf(false, 'open')).toBe('unsolved');
    expect(lookOf(true, 'stay')).toBe('stay');
    expect(lookOf(true, 'open')).toBe('open');
    expect(lookOf(true, 'remove')).toBe('removed');
    expect(artState('unsolved')).toBe('closed');
    expect(artState('stay')).toBe('closed');
    expect(artState('open')).toBe('open');
    expect(artState('removed')).toBe('removed');
  });

  it.each(OBJECTS.map((o) => o.id))('%s has its own open drawing and a trace when removed', (kind) => {
    const closed = art(kind, 'closed');
    const open = art(kind, 'open');
    const removed = art(kind, 'removed');
    expect(open).not.toBe(closed);
    expect(removed).not.toBe(closed);
    expect(open).toContain('data-state="open"');
    expect(removed).toContain('data-state="removed"');
    // The faint "where it was" outline is only drawn when asked for.
    expect(art(kind, 'removed', true).length).toBeGreaterThan(removed.length);
  });

  it('leaves a patch on the wall for hung things and a ring in the dust for the rest', () => {
    expect(art('painting', 'removed')).toContain('<circle'); // the nail
    expect(art('safe', 'removed')).toContain('<ellipse'); // the dust ring
    expect(removedText('clock')).toMatch(/wall/);
    expect(removedText('piano')).toMatch(/dust/);
  });

  it('describes every option for every object', () => {
    for (const o of OBJECTS) {
      expect(o.opened.length).toBeGreaterThan(10);
      for (const opt of AFTER_SOLVE_OPTIONS) expect(opt.blurb(o.id).length).toBeGreaterThan(10);
    }
    expect(AFTER_SOLVE_OPTIONS.map((o) => o.title)).toEqual(['Leave in plain sight', 'Open', 'Remove']);
  });

  it('says what happens in the stage list', () => {
    const cfg = escape.defaultConfig();
    expect(escape.describePlacement!(cfg, { object: 'safe', afterSolve: 'open' }, 0)).toBe('The Lobby · The safe · opens when solved');
    expect(escape.describePlacement!(cfg, { object: 'vase', afterSolve: 'remove' }, 1)).toBe('The Study · A vase · removed when solved');
    expect(escape.describePlacement!(cfg, { object: 'safe' }, 0)).toBe('The Lobby · The safe');
  });

  it('only animates objects solved while the board was open', () => {
    const before = new Set(['a']);
    const items = [
      { id: 'a', solved: true },
      { id: 'b', solved: true },
      { id: 'c', solved: false },
    ];
    expect(newlySolved(before, items)).toEqual(['b']);
  });
});

describe('the room map', () => {
  const stages: PlacementNeighbour[] = [
    { id: 's1', title: 'Lobby safe', placement: { object: 'safe', x: 0.3, y: 0.9 }, live: true, current: false, section: 0 },
    { id: 's2', title: 'This one', placement: { object: 'clock' }, live: true, current: true, section: 0 },
    { id: 's3', title: 'A draft', placement: { object: 'vase', x: 0.7, y: 0.95 }, live: false, current: false, section: 0 },
    { id: 's4', title: 'Upstairs', placement: { object: 'desk' }, live: true, current: false, section: 1 },
  ];

  it('shows every object on the same floor, in play order, with the unsaved edit', () => {
    const { entries, hiddenDrafts } = roomEntries(stages, 0, { object: 'tv', x: 0.5, y: 0.4 }, { drafts: true });
    expect(entries.map((e) => e.id)).toEqual(['s1', 's2', 's3']);
    expect(entries[1].placement).toEqual({ object: 'tv', x: 0.5, y: 0.4 });
    expect(hiddenDrafts).toBe(0);
  });

  it('can hide drafts, to show the room exactly as it plays today', () => {
    const { entries, hiddenDrafts } = roomEntries(stages, 0, {}, { drafts: false });
    expect(entries.map((e) => e.id)).toEqual(['s1', 's2']);
    expect(hiddenDrafts).toBe(1);
  });

  it('falls back to just this object when the caller gives no neighbours', () => {
    const { entries } = roomEntries(undefined, 0, { object: 'safe' }, { drafts: true });
    expect(entries).toEqual([{ id: CURRENT_ID, title: '', placement: { object: 'safe' }, live: true, current: true }]);
  });

  it('lays the map out exactly like the player board does', () => {
    const { entries } = roomEntries(stages, 0, stages[1].placement, { drafts: false });
    const onMap = placeObjects(entries).map((o) => [o.item.id, o.kind, o.x, o.y]);
    const onBoard = placeObjects([item('s1', stages[0].placement), item('s2', stages[1].placement)]).map((o) => [o.item.id, o.kind, o.x, o.y]);
    expect(onMap).toEqual(onBoard);
  });

  it('warns when this object shares a spot with another', () => {
    const { entries } = roomEntries(stages, 0, { object: 'chest', x: 0.3, y: 0.9 }, { drafts: false });
    const w = roomWarnings(placeObjects(entries));
    expect(w).toHaveLength(1);
    expect(w[0].kind).toBe('shared');
    expect(w[0].other.item.id).toBe('s1');
  });

  const pair = (shelfY: number, vaseY: number) =>
    placeObjects(
      roomEntries(
        [
          { id: 'shelf', title: 'Shelf', placement: { object: 'bookshelf', x: 0.5, y: shelfY }, live: true, current: false, section: 0 },
          { id: 'me', title: 'Me', placement: {}, live: true, current: true, section: 0 },
        ],
        0,
        { object: 'vase', x: 0.5, y: vaseY },
        { drafts: true },
      ).entries,
    );

  it('warns when this object is hidden behind another', () => {
    // A small vase standing just behind a big bookshelf: players can barely see it.
    const placed = pair(0.9, 0.8);
    expect(coveredShare(placed[0], placed[1])).toBe(1);
    expect(roomWarnings(placed)).toMatchObject([{ kind: 'overlap', behind: 'this' }]);
  });

  it('warns when this object hides another', () => {
    // Swap them: the bookshelf (the one being edited) now hides most of a vase behind it.
    const placed = placeObjects(
      roomEntries(
        [
          { id: 'vase', title: 'Vase', placement: { object: 'vase', x: 0.5, y: 0.8 }, live: true, current: false, section: 0 },
          { id: 'me', title: 'Me', placement: {}, live: true, current: true, section: 0 },
        ],
        0,
        { object: 'bookshelf', x: 0.5, y: 0.9 },
        { drafts: true },
      ).entries,
    );
    expect(roomWarnings(placed)).toMatchObject([{ kind: 'overlap', behind: 'other' }]);
  });

  it('doesn’t fuss when a small thing stands in front of a big one', () => {
    expect(roomWarnings(pair(0.86, 0.92))).toEqual([]);
  });

  it('says nothing when objects have room to breathe', () => {
    const { entries } = roomEntries(stages, 0, { object: 'clock', x: 0.7, y: 0.3 }, { drafts: true });
    expect(roomWarnings(placeObjects(entries))).toEqual([]);
  });
});

describe('placementNeighbours (control panel → placement editor)', () => {
  const base = { placement: {}, title: 't' };
  it('numbers floors the way the board does, counting the edited stage as live', () => {
    const list = placementNeighbours(
      [
        { ...base, id: 'a', enabled: true, checkpoint: false, position: 1 },
        { ...base, id: 'b', enabled: false, checkpoint: false, position: 2 }, // the one being edited (a draft)
        { ...base, id: 'c', enabled: true, checkpoint: true, position: 3 },
        { ...base, id: 'd', enabled: false, checkpoint: false, position: 4 }, // another draft, upstairs
        { ...base, id: 'e', enabled: true, checkpoint: false, position: 0 },
      ],
      'b',
    );
    expect(list.map((x) => x.id)).toEqual(['e', 'a', 'b', 'c', 'd']);
    expect(Object.fromEntries(list.map((x) => [x.id, x.section]))).toEqual({ e: 0, a: 0, b: 0, c: 1, d: 1 });
    expect(list.find((x) => x.id === 'b')).toMatchObject({ current: true, live: false });
    expect(list.find((x) => x.id === 'd')).toMatchObject({ current: false, live: false });
  });
});
