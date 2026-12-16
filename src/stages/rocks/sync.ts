import type { ActResult } from '../types';

/**
 * Keeps the rock count honest between this screen, the server and any
 * teammates unloading the same truck.
 * ─────────────────────────────────────────────────────────────────────────
 * The server only stores ONE number — how many rocks the team has unloaded
 * (`total`) — and accepts at most a few rocks a second per person. Each
 * screen knows which rocks IT took out. What it needs from the server is
 * how many everybody else took (`others`), so it can take that many off the
 * top of its heap.
 *
 *   others = total (from the server) − my rocks the server has accepted
 *
 * Both numbers come back in the same reply, so they always agree. `others`
 * only ever goes up, which is what stops rocks reappearing ("teleporting
 * back") while a batch is in flight. Requests are strictly one at a time.
 *
 * Every TICK_MS the engine sends whatever I've dropped since last time. If
 * there's nothing to send it polls instead (every POLL_MS) so a teammate's
 * progress shows up — and their solve is noticed — without a refresh.
 * Polling pauses while the tab is hidden.
 *
 * Framework-free so it can be unit-tested with a fake `send`.
 */

export interface SyncSnapshot {
  /** Rocks unloaded by anyone but me (including before I opened the stage). */
  others: number;
  /** My rocks the server hasn't accepted yet. */
  pending: number;
  /** The server's team total, as last heard. */
  total: number;
}

export interface RockSyncOptions {
  count: number;
  /** The team total when the stage was opened. */
  initialTotal: number;
  /** Calls the stage's act(): 'unload' with { n }, or 'start' to just read the total. */
  send: (action: 'unload' | 'start', payload?: { n: number }) => Promise<ActResult & { unloaded?: number; accepted?: number; already?: boolean }>;
  onChange: (s: SyncSnapshot) => void;
  /** Overridable for tests. */
  tickMs?: number;
  pollMs?: number;
  isVisible?: () => boolean;
}

export interface RockSync {
  start(): void;
  stop(): void;
  /** I just dropped `n` rocks outside the truck. */
  add(n: number): void;
  /** Send everything pending now (retrying through the rate limit). Resolves false if it couldn't. */
  flush(): Promise<boolean>;
  /** Read the team total now. */
  poll(): Promise<void>;
  snapshot(): SyncSnapshot;
}

export const TICK_MS = 1000;
export const POLL_MS = 2000;
/** Quiet period after a failed request, so being offline doesn't hammer the server (or the toasts). */
export const BACKOFF_MS = 10_000;

export function createRockSync(o: RockSyncOptions): RockSync {
  const tickMs = o.tickMs ?? TICK_MS;
  const pollMs = o.pollMs ?? POLL_MS;
  const visible = o.isVisible ?? (() => typeof document === 'undefined' || document.visibilityState === 'visible');

  let total = o.initialTotal;
  let others = o.initialTotal;
  let pending = 0;
  let mineAccepted = 0;
  let busy: Promise<void> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let lastPoll = 0;
  /** After a failed request (offline, server hiccup) wait a bit before trying again. */
  let retryAt = 0;
  let stopped = false;

  const emit = () => o.onChange({ others, pending, total });

  /** Folds a server reply in. `accepted` is how many of MY rocks it took this time. */
  const absorb = (r: { unloaded?: number; already?: boolean } | null, accepted: number) => {
    if (!r) return;
    if (r.already) {
      // A teammate already finished the stage; the host takes it from here.
      stopped = true;
      return;
    }
    mineAccepted += accepted;
    pending = Math.max(0, pending - accepted);
    if (typeof r.unloaded === 'number') {
      total = r.unloaded;
      others = Math.max(others, total - mineAccepted);
      // Truck's full-count reached: anything still queued was already taken by someone.
      if (total >= o.count) pending = 0;
    }
    emit();
  };

  /** One request at a time. */
  const exclusive = (job: () => Promise<void>) => {
    if (busy) return busy;
    busy = job().finally(() => {
      busy = null;
    });
    return busy;
  };

  const sendPending = () =>
    exclusive(async () => {
      const n = pending;
      if (!n || stopped) return;
      const r = await o.send('unload', { n }).catch(() => null);
      if (!r) retryAt = Date.now() + BACKOFF_MS;
      absorb(r, r ? Math.min(n, Math.max(0, r.accepted ?? 0)) : 0);
    });

  const poll = () =>
    exclusive(async () => {
      if (stopped) return;
      lastPoll = Date.now();
      const r = await o.send('start').catch(() => null);
      if (!r) retryAt = Date.now() + BACKOFF_MS;
      absorb(r, 0);
    });

  const tick = () => {
    if (stopped || Date.now() < retryAt) return;
    if (pending > 0) void sendPending();
    else if (visible() && Date.now() - lastPoll >= pollMs) void poll();
  };

  return {
    start() {
      stopped = false;
      if (!timer) timer = setInterval(tick, tickMs);
    },
    stop() {
      stopped = true;
      if (timer) clearInterval(timer);
      timer = null;
    },
    add(n) {
      pending += n;
      emit();
    },
    async flush() {
      // The server allows a few rocks a second, so a big final batch can take a couple of tries.
      for (let i = 0; i < 12 && pending > 0 && !stopped; i++) {
        if (busy) await busy;
        await sendPending();
        if (pending > 0) await new Promise((res) => setTimeout(res, 400));
      }
      return pending === 0;
    },
    async poll() {
      if (busy) await busy;
      await poll();
    },
    snapshot: () => ({ others, pending, total }),
  };
}
