import answer from './answer';
import captcha from './captcha';
import circle from './circle';
import geo from './geo';
import page from './page';
import quiz from './quiz';
import sync from './sync';
import chess from './chess';
import clicker from './clicker';
import coinflip from './coinflip';
import interstitial from './interstitial';
import passcode from './passcode';
import runner from './runner';
import wordwall from './wordwall';
// v3 · family-puzzle types
import catchGame from './catch';
import connections from './connections';
import crossword from './crossword';
import decisions from './decisions';
import espresso from './espresso';
import hotspot from './hotspot';
import lineup from './lineup';
import match from './match';
import order from './order';
import overunder from './overunder';
import rocks from './rocks';
import seatfinder from './seatfinder';
import type { StageModule } from './types';

/**
 * Every puzzle type the game knows about, in the order the "Add stage"
 * dialog lists them. To add a type: create src/stages/<type>/ and add it here.
 */
export const STAGE_MODULES: StageModule[] = [
  answer,
  quiz,
  order,
  match,
  connections,
  crossword,
  overunder,
  decisions,
  hotspot,
  lineup,
  seatfinder,
  catchGame,
  espresso,
  rocks,
  captcha,
  circle,
  geo,
  sync,
  wordwall,
  chess,
  runner,
  passcode,
  coinflip,
  clicker,
  page,
  interstitial,
];

const byType = new Map(STAGE_MODULES.map((m) => [m.type, m]));

export function stageModule(type: string): StageModule | undefined {
  return byType.get(type);
}
