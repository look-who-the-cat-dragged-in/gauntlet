import { useCallback, useEffect, useRef, useState } from 'react';
import { backend } from '../../lib/backend';

/**
 * Lines this device's clock up with the server's, NTP style: ask the server
 * for the time a few times, and trust the round trip that came back fastest
 * (its midpoint is the best guess at "when the server read its clock").
 * Error is at most half that round trip — usually a few tens of ms.
 */
export interface ServerClock {
  /** Server epoch ms ≈ client epoch ms + offset. */
  offset: number;
  /** Fastest round trip seen, ms. */
  rtt: number;
  ready: boolean;
  /** Convert a high-resolution event timestamp (event.timeStamp) to server ms. */
  toServer: (eventTimeStamp: number) => number;
  /** Server ms right now. */
  now: () => number;
  resync: () => void;
}

const SAMPLES = 6;
const RESYNC_MS = 20_000;

/** Client wall-clock in ms, from the monotonic performance clock. */
const clientNow = () => performance.timeOrigin + performance.now();

async function sample(): Promise<{ offset: number; rtt: number } | null> {
  const t0 = clientNow();
  try {
    const server = Number(await backend().rpc<number>('player_clock'));
    const t1 = clientNow();
    if (!Number.isFinite(server)) return null;
    return { offset: server - (t0 + t1) / 2, rtt: t1 - t0 };
  } catch {
    return null;
  }
}

export function useServerClock(): ServerClock {
  const [best, setBest] = useState<{ offset: number; rtt: number } | null>(null);
  const bestRef = useRef(best);
  bestRef.current = best;

  const resync = useCallback(async () => {
    let winner: { offset: number; rtt: number } | null = null;
    for (let i = 0; i < SAMPLES; i++) {
      const s = await sample();
      if (s && (!winner || s.rtt < winner.rtt)) winner = s;
    }
    if (winner) setBest(winner);
  }, []);

  useEffect(() => {
    void resync();
    const id = window.setInterval(() => document.visibilityState === 'visible' && void resync(), RESYNC_MS);
    const onVis = () => document.visibilityState === 'visible' && void resync();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [resync]);

  const offset = best?.offset ?? 0;
  return {
    offset,
    rtt: best?.rtt ?? 0,
    ready: !!best,
    toServer: (ts: number) => performance.timeOrigin + ts + (bestRef.current?.offset ?? 0),
    now: () => clientNow() + (bestRef.current?.offset ?? 0),
    resync: () => void resync(),
  };
}
