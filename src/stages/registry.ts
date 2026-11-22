import answer from './answer';
import chess from './chess';
import clicker from './clicker';
import coinflip from './coinflip';
import interstitial from './interstitial';
import passcode from './passcode';
import runner from './runner';
import wordwall from './wordwall';
import type { StageModule } from './types';

/**
 * Every puzzle type the game knows about, in the order the "Add stage"
 * dialog lists them. To add a type: create src/stages/<type>/ and add it here.
 */
export const STAGE_MODULES: StageModule[] = [answer, wordwall, chess, runner, passcode, coinflip, clicker, interstitial];

const byType = new Map(STAGE_MODULES.map((m) => [m.type, m]));

export function stageModule(type: string): StageModule | undefined {
  return byType.get(type);
}
