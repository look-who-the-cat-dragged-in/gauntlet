import { Eraser, Search, Shuffle, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtInt } from '../../lib/format';
import { Button, CardSection, Field, NumberInput, Row, Stack, Switch } from '../../ui';
import { Callout } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import { Board } from './Board';
import type { ChessPublic } from './index';
import { PieceSvg } from './pieces';
import { applyMove, moveName, PIECE_NAMES, PIECE_TYPES, toGrid, type BoardSpec, type Piece, type PieceType } from './rules';
import type { SolveResult } from './solver';
import s from './chess.module.css';

type Tool = PieceType | 'erase';

function useSolverWorker() {
  const worker = useRef<Worker | null>(null);
  const seq = useRef(0);
  const waiting = useRef(new Map<number, (v: unknown) => void>());
  useEffect(() => {
    const w = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; result: unknown }>) => {
      waiting.current.get(e.data.id)?.(e.data.result);
      waiting.current.delete(e.data.id);
    };
    worker.current = w;
    return () => w.terminate();
  }, []);
  return <T,>(msg: object) =>
    new Promise<T>((resolve) => {
      const id = ++seq.current;
      waiting.current.set(id, resolve as (v: unknown) => void);
      worker.current?.postMessage({ id, ...msg });
    });
}

export default function ChessEditor({ value, onChange }: EditorProps<ChessPublic, Record<string, never>>) {
  const board = value.public.board;
  const setBoard = (next: BoardSpec) => onChange({ ...value, public: { ...value.public, board: next } });
  const [tool, setTool] = useState<Tool>('Q');
  const [check, setCheck] = useState<SolveResult | null>(null);
  const [busy, setBusy] = useState<'solve' | 'generate' | null>(null);
  const [genCount, setGenCount] = useState<number | null>(6);
  const [reveal, setReveal] = useState(false);
  const run = useSolverWorker();
  const grid = useMemo(() => toGrid(board), [board]);

  useEffect(() => {
    setCheck(null);
    setReveal(false);
  }, [board]);

  const resize = (rows: number, cols: number) =>
    setBoard({ rows, cols, pieces: board.pieces.filter((p) => p.r < rows && p.c < cols) });

  const onSquare = (r: number, c: number) => {
    const rest = board.pieces.filter((p) => !(p.r === r && p.c === c));
    const existing = board.pieces.find((p) => p.r === r && p.c === c);
    if (tool === 'erase' || existing?.t === tool) setBoard({ ...board, pieces: rest });
    else setBoard({ ...board, pieces: [...rest, { t: tool, r, c } as Piece] });
  };

  const solveNow = async () => {
    setBusy('solve');
    setCheck(await run<SolveResult>({ kind: 'solve', board }));
    setBusy(null);
  };

  const generateNow = async () => {
    const n = Math.max(2, Math.min(board.rows * board.cols, genCount ?? 6));
    setBusy('generate');
    const res = await run<{ board: BoardSpec; check: SolveResult } | null>({ kind: 'generate', rows: board.rows, cols: board.cols, pieces: n });
    setBusy(null);
    if (res) {
      setBoard(res.board);
      window.setTimeout(() => setCheck(res.check), 0);
    }
  };

  const solutionText = useMemo(() => {
    if (!check?.example) return '';
    let g = grid;
    return check.example
      .map((m, i) => {
        const name = `${i + 1}. ${moveName(board.rows, g, m)}`;
        g = applyMove(g, m);
        return name;
      })
      .join('   ');
  }, [check, grid, board.rows]);

  return (
    <Stack>
      <CardSection title="Board" description="Pick a piece, then click squares to place it. Click a piece again (or use the eraser) to remove it.">
        <Stack>
          <Row>
            <Field label="Rows">
              <NumberInput integer min={2} max={8} value={board.rows} onChange={(v) => resize(Math.max(2, Math.min(8, v ?? 4)), board.cols)} />
            </Field>
            <Field label="Columns">
              <NumberInput integer min={2} max={8} value={board.cols} onChange={(v) => resize(board.rows, Math.max(2, Math.min(8, v ?? 4)))} />
            </Field>
          </Row>
          <div className={s.palette} role="toolbar" aria-label="Pieces">
            {PIECE_TYPES.map((t) => (
              <button key={t} className={s.paletteBtn} aria-pressed={tool === t} onClick={() => setTool(t)} title={PIECE_NAMES[t]}>
                <PieceSvg type={t} />
              </button>
            ))}
            <button className={`${s.paletteBtn} ${s.erase}`} aria-pressed={tool === 'erase'} onClick={() => setTool('erase')} title="Eraser">
              <Eraser />
            </button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <Board grid={grid} onSquare={onSquare} maxSize={440} label="Puzzle editor" />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button icon={<Search />} onClick={solveNow} loading={busy === 'solve'} disabled={board.pieces.length < 2}>
              Check solvability
            </Button>
            <Button variant="ghost" icon={<Trash2 />} onClick={() => setBoard({ ...board, pieces: [] })} disabled={!board.pieces.length}>
              Clear
            </Button>
          </div>
          {check && <SolveCallout check={check} />}
          {check?.example && (
            <>
              <Switch checked={reveal} onCheckedChange={setReveal} label="Show one solution" hint="Only you can see this." />
              {reveal && <Callout>{solutionText}</Callout>}
            </>
          )}
        </Stack>
      </CardSection>

      <CardSection title="Generate a puzzle" description="Builds a board that is solvable by construction, then checks it.">
        <Row>
          <Field label="Pieces">
            <NumberInput integer min={2} max={board.rows * board.cols} value={genCount} onChange={setGenCount} />
          </Field>
          <div style={{ alignSelf: 'end' }}>
            <Button icon={<Shuffle />} onClick={generateNow} loading={busy === 'generate'}>
              Generate
            </Button>
          </div>
        </Row>
      </CardSection>
    </Stack>
  );
}

function SolveCallout({ check }: { check: SolveResult }) {
  if (!check.complete && !check.solvable)
    return <Callout tone="warn">Too big to search exhaustively ({fmtInt(check.nodes)} positions checked, no solution found yet).</Callout>;
  if (!check.solvable) return <Callout tone="bad">Not solvable — no sequence of captures leaves a single piece.</Callout>;
  const count = check.capped ? `over ${fmtInt(check.solutions)}` : fmtInt(check.solutions);
  return (
    <Callout tone="good">
      <strong>Solvable.</strong> {count} distinct solution{check.solutions === 1 ? '' : 's'}
      {!check.complete && ' found so far (search stopped early)'}. Fewer solutions means a harder puzzle.
    </Callout>
  );
}
