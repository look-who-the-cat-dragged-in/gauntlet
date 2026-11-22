import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import s from './wordwall.module.css';

const PAD_X = 28;
const PAD_Y = 26;
const TILE_H = 1100;
const FONT = (size: number) => `400 ${size}px "Inter Variable", ui-sans-serif, system-ui, sans-serif`;

interface Layout {
  lines: { start: number; end: number; xs: Float32Array }[];
  height: number;
  lineHeight: number;
}

/**
 * Draws the wall on <canvas> tiles: nothing to select, search, copy or
 * inspect in the DOM. Tiles render lazily as they scroll into view.
 */
export function WallCanvas({ words, fontSize }: { words: string[]; fontSize: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [fontsReady, setFontsReady] = useState(false);
  const [visible, setVisible] = useState<Set<number>>(() => new Set([0, 1]));
  const color = useRef({ text: '#e8e1d3' });

  useEffect(() => {
    let alive = true;
    document.fonts
      .load(FONT(fontSize))
      .catch(() => undefined)
      .finally(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, [fontSize]);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    color.current.text = getComputedStyle(el).getPropertyValue('--text').trim() || '#e8e1d3';
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)));
    ro.observe(el);
    setWidth(Math.floor(el.clientWidth));
    return () => ro.disconnect();
  }, []);

  const layout: Layout | null = useMemo(() => {
    if (!width || !fontsReady) return null;
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = FONT(fontSize);
    const space = ctx.measureText(' ').width;
    const maxW = width - PAD_X * 2;
    const lineHeight = Math.round(fontSize * 1.75);
    const lines: Layout['lines'] = [];
    let start = 0;
    let x = 0;
    let xs: number[] = [];
    for (let i = 0; i < words.length; i++) {
      const w = ctx.measureText(words[i]).width;
      if (x > 0 && x + w > maxW) {
        lines.push({ start, end: i, xs: Float32Array.from(xs) });
        start = i;
        x = 0;
        xs = [];
      }
      xs.push(x);
      x += w + space;
    }
    if (xs.length) lines.push({ start, end: words.length, xs: Float32Array.from(xs) });
    return { lines, lineHeight, height: lines.length * lineHeight + PAD_Y * 2 };
  }, [words, width, fontSize, fontsReady]);

  const tiles = layout ? Math.ceil(layout.height / TILE_H) : 0;

  // Track which tiles are near the viewport.
  useEffect(() => {
    if (!layout || !wrap.current) return;
    const nodes = [...wrap.current.querySelectorAll<HTMLCanvasElement>('canvas[data-tile]')];
    const io = new IntersectionObserver(
      (entries) =>
        setVisible((prev) => {
          const next = new Set(prev);
          for (const e of entries) {
            const i = Number((e.target as HTMLElement).dataset.tile);
            if (e.isIntersecting) next.add(i);
          }
          return next;
        }),
      { rootMargin: '1200px 0px' },
    );
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [layout, tiles]);

  return (
    <div
      ref={wrap}
      className={s.wall}
      style={{ height: layout?.height ?? 600 }}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`A wall of ${words.length > 0 ? 'many' : 'no'} words`}
      role="img"
    >
      {layout &&
        Array.from({ length: tiles }, (_, i) => (
          <Tile key={`${i}-${width}-${fontSize}`} index={i} layout={layout} words={words} width={width} fontSize={fontSize} active={visible.has(i)} color={color.current.text} />
        ))}
    </div>
  );
}

function Tile({
  index,
  layout,
  words,
  width,
  fontSize,
  active,
  color,
}: {
  index: number;
  layout: Layout;
  words: string[];
  width: number;
  fontSize: number;
  active: boolean;
  color: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const top = index * TILE_H;
  const height = Math.min(TILE_H, layout.height - top);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !active) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = FONT(fontSize);
    ctx.fillStyle = color;
    ctx.textBaseline = 'alphabetic';
    const { lines, lineHeight } = layout;
    const first = Math.max(0, Math.floor((top - PAD_Y) / lineHeight) - 1);
    const last = Math.min(lines.length - 1, Math.ceil((top + height - PAD_Y) / lineHeight) + 1);
    for (let li = first; li <= last; li++) {
      const line = lines[li];
      const baseline = PAD_Y + li * lineHeight + lineHeight * 0.68 - top;
      for (let i = line.start; i < line.end; i++) ctx.fillText(words[i], PAD_X + line.xs[i - line.start], baseline);
    }
  }, [active, color, fontSize, height, layout, top, width, words]);

  return <canvas ref={ref} data-tile={index} className={s.tile} style={{ top, height }} />;
}
