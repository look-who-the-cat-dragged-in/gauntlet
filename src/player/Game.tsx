import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Eye, LogOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../lib/backend';
import { initials } from '../lib/format';
import { useLatest, usePageVisible } from '../lib/hooks';
import type { ActResult } from '../stages/types';
import { CenteredSpinner, IconButton, Menu, useToast } from '../ui';
import { Emblem } from '../ui/Emblem';
import { isSessionError, playerApi, type PlayerMessage, type PlayerState, type StageState } from './api';
import { Completion } from './Completion';
import { InboxDialog, MessageQueue } from './Messages';
import { NetworkError, PreviewDone } from './Screens';
import type { PlayerSession } from './session';
import { SolvedOverlay } from './SolvedOverlay';
import { StageHost } from './StageHost';
import s from './player.module.css';

const HEARTBEAT_VISIBLE_MS = 15_000;
const HEARTBEAT_HIDDEN_MS = 60_000;

export function Game({ session, onEnded }: { session: PlayerSession; onEnded: (reason: string) => void }) {
  const { token, preview } = session;
  const qc = useQueryClient();
  const toast = useToast();
  const visible = usePageVisible();
  const queryKey = useMemo(() => ['player-state', token], [token]);

  const state = useQuery({
    queryKey,
    queryFn: () => playerApi.state(token),
    retry: (n, err) => !isSessionError(err) && n < 2,
    staleTime: 2_000,
  });

  const data = state.data;
  const endedRef = useLatest(onEnded);

  // Any session error (signed in elsewhere, revoked…) ends the game screen.
  useEffect(() => {
    if (state.error && isSessionError(state.error)) endedRef.current((state.error as ApiError).code);
  }, [state.error, endedRef]);

  // ---- Solve flow: freeze the solved stage under an overlay until "Next". ----
  const [solved, setSolved] = useState<{ stage: StageState; seconds: number | null } | null>(null);
  const pendingSolve = useRef<{ stageId: string; seconds: number | null; timer: number } | null>(null);
  const solvedRef = useLatest(solved);

  const showSolved = useCallback(
    (stage: StageState) => {
      const p = pendingSolve.current;
      if (p) window.clearTimeout(p.timer);
      pendingSolve.current = null;
      setSolved((cur) => cur ?? { stage, seconds: p?.seconds ?? null });
    },
    [],
  );

  const refetch = useCallback(() => {
    if (!solvedRef.current) void qc.invalidateQueries({ queryKey });
  }, [qc, queryKey, solvedRef]);

  // ---- Heartbeat: keeps time, notices GM changes and new messages. ----
  const stampRef = useLatest(data?.stamp);
  const stageIdRef = useLatest(data?.status === 'playing' ? data.stage.id : null);
  const unseenRef = useLatest(data ? data.messages.filter((m) => !m.seenAt).length : 0);
  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const beat = async () => {
      try {
        const hb = await playerApi.heartbeat(token, document.visibilityState === 'visible');
        if (cancelled) return;
        if (hb.stamp !== stampRef.current || hb.stageId !== stageIdRef.current || hb.unseen > unseenRef.current) refetch();
      } catch (err) {
        if (isSessionError(err)) return endedRef.current((err as ApiError).code);
      }
      if (!cancelled) timer = window.setTimeout(beat, document.visibilityState === 'visible' ? HEARTBEAT_VISIBLE_MS : HEARTBEAT_HIDDEN_MS);
    };
    timer = window.setTimeout(beat, visible ? 1_500 : HEARTBEAT_HIDDEN_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [token, visible, refetch, stampRef, stageIdRef, unseenRef, endedRef]);

  // ---- Messages ----
  const [acked, setAcked] = useState<Set<string>>(() => new Set());
  const [inboxOpen, setInboxOpen] = useState(false);
  const unseen: PlayerMessage[] = useMemo(
    () => (data?.messages ?? []).filter((m) => !m.seenAt && !acked.has(m.id)).reverse(),
    [data?.messages, acked],
  );
  const ack = useCallback(
    (ids: string[]) => {
      setAcked((prev) => new Set([...prev, ...ids]));
      playerApi.ack(token, ids).catch(() => undefined);
    },
    [token],
  );

  useEffect(() => {
    if (data?.game.title) document.title = data.game.title;
  }, [data?.game.title]);

  // ---- Acting on the current stage ----
  const current = data?.status === 'playing' ? data.stage : null;
  const act = useCallback(
    async (action: string, payload?: unknown): Promise<ActResult> => {
      if (!current) return { ok: false, error: 'stale_stage' };
      try {
        const r = await playerApi.act(token, current.id, action, payload);
        if (!r.ok && r.error === 'stale_stage') {
          toast({ title: 'This stage changed', body: 'Loading the latest version…', tone: 'info' });
          refetch();
        }
        if (r.solved && !pendingSolve.current) {
          const stage = current;
          const seconds = typeof r.solvedInSeconds === 'number' ? r.solvedInSeconds : null;
          // Stages call complete() after their own animation; this is the safety net.
          pendingSolve.current = { stageId: stage.id, seconds, timer: window.setTimeout(() => showSolved(stage), 4_000) };
        }
        return r;
      } catch (err) {
        if (isSessionError(err)) endedRef.current((err as ApiError).code);
        else if (err instanceof ApiError && err.code === 'network')
          toast({ title: 'Connection lost', body: 'Check your connection and try again.', tone: 'error' });
        throw err;
      }
    },
    [current, token, toast, refetch, showSolved, endedRef],
  );

  const complete = useCallback(() => {
    if (current && pendingSolve.current?.stageId === current.id) showSolved(current);
  }, [current, showSolved]);

  const next = useCallback(() => {
    setSolved(null);
    void qc.invalidateQueries({ queryKey });
  }, [qc, queryKey]);

  const signOut = useCallback(async () => {
    await playerApi.logout(token).catch(() => undefined);
    onEnded('session_signed_out');
  }, [token, onEnded]);

  // ---- Render ----
  if (!data) {
    if (state.error && !isSessionError(state.error)) return <NetworkError onRetry={() => state.refetch()} />;
    return <CenteredSpinner />;
  }

  const shown: PlayerState = data;
  const stage = solved?.stage ?? (shown.status === 'playing' ? shown.stage : null);

  return (
    <>
      <header className={s.header}>
        <div className={s.brand}>
          <Emblem className={s.emblem} />
          <span>{shown.game.title}</span>
        </div>
        <div className={s.stagePillWrap}>
          {stage && stage.number != null && (
            <span className={s.stagePill}>
              Stage <b>{stage.number}</b>
              {stage.total != null && <> / {stage.total}</>}
            </span>
          )}
        </div>
        <div className={s.headerActions}>
          {!preview && (
            <span className={s.bellWrap}>
              <IconButton label="Messages" icon={<Bell />} onClick={() => setInboxOpen(true)} />
              {unseen.length > 0 && <span className={s.bellDot} />}
            </span>
          )}
          <Menu
            trigger={
              <button className={s.avatarBtn} aria-label="Account">
                <span className={s.avatar}>{initials(shown.player.displayName)}</span>
              </button>
            }
            items={[
              { heading: shown.player.displayName },
              preview
                ? { label: 'Close preview', icon: <Eye />, onSelect: () => window.close() }
                : { label: 'Sign out', icon: <LogOut />, onSelect: signOut },
            ]}
          />
        </div>
      </header>

      {preview && (
        <div className={s.previewBar}>
          <Eye />
          Preview mode — this is exactly what players see. Nothing you do here affects them.
        </div>
      )}

      {stage ? (
        <StageHost key={stage.id} stage={stage} act={act} complete={complete} preview={preview} />
      ) : shown.status === 'complete' ? (
        <Completion {...shown.complete} />
      ) : shown.status === 'preview_done' ? (
        <PreviewDone title={shown.stage?.title} />
      ) : null}

      {solved && <SolvedOverlay seconds={solved.seconds} onContinue={next} preview={preview} />}
      {!preview && !solved && <MessageQueue messages={unseen} onAck={ack} />}
      {!preview && <InboxDialog open={inboxOpen} onOpenChange={setInboxOpen} messages={shown.messages} />}
    </>
  );
}
