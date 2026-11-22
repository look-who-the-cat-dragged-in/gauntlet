/// <reference lib="webworker" />
import type { BoardSpec } from './rules';
import { generate, solve } from './solver';

type Req = { id: number; kind: 'solve'; board: BoardSpec } | { id: number; kind: 'generate'; rows: number; cols: number; pieces: number };

self.onmessage = (e: MessageEvent<Req>) => {
  const req = e.data;
  if (req.kind === 'solve') {
    self.postMessage({ id: req.id, result: solve(req.board) });
  } else {
    const board = generate(req.rows, req.cols, req.pieces);
    self.postMessage({ id: req.id, result: board ? { board, check: solve(board) } : null });
  }
};
