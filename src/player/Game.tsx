import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bell, Eye, LogOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../lib/backend';
import { initials } from '../lib/format';
import { useLatest, usePageVisible } from '../lib/hooks';
import { safeSession } from '../lib/storage';
import type { ActResult } from '../stages/types';
import { Button, CenteredSpinner, IconButton, Menu, useToast } from '../ui';
import { Emblem } from '../ui/Emblem';
import { stageModule } from '../stages/registry';
import { isSessionError, playerApi, type Board as BoardData, type PlayerMessage, type PlayerState, type Presence, type StageState, type TeamMember } from './api';
import { Board } from './Board';
import { ThemedBoard } from './ThemedBoard';
import { Completion } from './Completion';
import { InboxDialog, MessageQueue } from './Messages';
import { EmptyGame, NetworkError, PreviewDone } from './Screens';
import type { PlayerSession } from './session';
import { SolvedOverlay } from './SolvedOverlay';
import { StageHost } from './StageHost';
import { TeamAvatars, Waiting } from './Team';
import s from './player.module.css';

const HEARTBEAT_VISIBLE_MS = 15_000;
const HEARTBEAT_WAITING_MS = 5_000;
const HEARTBEAT_HIDDEN_MS = 60_000;
/**
 * While a teammate has the same challenge open, check in more often: if they
 * solve it, this screen moves on within a few seconds instead of waiting for
 * the next 15-second beat (or a refresh).
 */
const HEARTBEAT_COOP_MS = 4_000;

/** Remember which challenge is open across a refresh (per tab, per sign-in). */
const openKey = (token: string) => `gauntlet.open.${token.slice(0, 12)}`;

/**
 * The signed-in game. In board mode the team sees every challenge in the
 * current section and each person opens whichever they like (`openId`); in
 * path mode the server hands out one stage at a time, as before.
 */
export function Game({ session, onEnded }: { session: PlayerSession; onEnded: (reason: string) => void }) {
  const { token, preview } = session;
  const qc = useQueryClient();
  const toast = useToast();
  const visible = usePageVisible();
  const [openId, setOpenIdState] = useState<string | null>(() => (preview ? null : safeSession.get(openKey(token))));
  const setOpenId = useCallback(
    (id: string | null) => {
      setOpenIdState(id);
      if (id) safeSession.set(openKey(token), id);
      else safeSession.remove(openKey(token));
    },
    [token],
  );
  const queryKey = useMemo(() => ['player-state', token, openId], [token, openId]);

  const state = useQuery({
    queryKey,
    queryFn: () => playerApi.state(token, openId),
    retry: (n, err) => !isSessionError(err) && n < 2,
    staleTime: 2_000,
    // Switching between the board and a challenge keeps the old screen up until the new one arrives.
    placeholderData: keepPreviousData,
  });

  const data = state.data;
  const endedRef = useLatest(onEnded);
  const mode = data?.game.playMode ?? 'board';

  // Any session error (signed in elsewhere, revoked…) ends the game screen.
  useEffect(() => {
    if (state.error && isSessionError(state.error)) endedRef.current((state.error as ApiError).code);
  }, [state.error, endedRef]);

  // ---- Presence, refreshed by every heartbeat ----
  const [presence, setPresence] = useState<Record<string, Presence>>({});
  const members: TeamMember[] = useMemo(() => (data?.team.members ?? []).map((m) => ({ ...m, ...(presence[m.id] ?? {}) })), [data?.team.members, presence]);
  const [board, setBoard] = useState<BoardData | null>(null);
  useEffect(() => {
    if (data && 'board' in data && data.board) setBoard(data.board);
  }, [data]);

  // ---- Solve flow ----
  // 1. The winning act() comes back `solved`: the stage is HELD on screen (even
  //    if a refetch meanwhile says the team has moved on) so its own success
  //    moment can play — or, for `holdsSolve` stages, wait for the player.
  // 2. The stage calls complete() (or the safety timer fires): the solved
  //    overlay covers it until "Next".
  const [solved, setSolved] = useState<{ stage: StageState; seconds: number | null } | null>(null);
  const [holding, setHolding] = useState<StageState | null>(null);
  const pendingSolve = useRef<{ stage: StageState; seconds: number | null; timer: number } | null>(null);
  const solvedRef = useLatest(solved);

  const showSolved = useCallback((stage: StageState) => {
    const p = pendingSolve.current;
    if (p) window.clearTimeout(p.timer);
    pendingSolve.current = null;
    setHolding(null);
    setSolved((cur) => cur ?? { stage, seconds: p?.seconds ?? null });
  }, []);

  const refetch = useCallback(() => {
    // Mid-solve the screen is frozen on purpose; "Next" refreshes everything.
    if (!solvedRef.current && !pendingSolve.current) void qc.invalidateQueries({ queryKey: ['player-state', token] });
  }, [qc, token, solvedRef]);

  // The stage you asked for closed (a teammate solved it, or the GM moved it): back to the board.
  const isPlaceholder = state.isPlaceholderData;
  useEffect(() => {
    // Ignore the previous screen kept up while the new one loads.
    if (!data || isPlaceholder || data.status !== 'board' || !openId) return;
    const closed = data.closed;
    setOpenId(null);
    if (closed?.id === openId && closed.solved && !closed.solvedByMe) {
      toast({
        title: closed.solvedBy === 'gm' ? `“${closed.title}” was skipped for you` : `${closed.solvedBy} solved “${closed.title}”`,
        body: 'Back to the board.',
        tone: 'success',
      });
    }
  }, [data, isPlaceholder, openId, setOpenId, toast]);

  // ---- Heartbeat: keeps time, notices team & GM changes and new messages. ----
  const current = data?.status === 'playing' ? data.stage : null;
  const stampRef = useLatest(data?.stamp);
  const stageIdRef = useLatest(current?.id ?? null);
  const unseenRef = useLatest(data ? data.messages.filter((m) => !m.seenAt).length : 0);
  const waitingRef = useLatest(data?.status === 'waiting');
  const modeRef = useLatest(mode);
  const meIdRef = useLatest(data?.team.members.find((m) => m.me)?.id ?? null);
  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    /** A teammate is on the same challenge right now (from the last beat). */
    let coop = false;
    const beat = async () => {
      try {
        const hb = await playerApi.heartbeat(token, document.visibilityState === 'visible', stageIdRef.current);
        if (cancelled) return;
        setPresence(Object.fromEntries(hb.team.map(({ id, ...p }) => [id, p])));
        const pathMoved = modeRef.current === 'path' && hb.stageId !== stageIdRef.current;
        if (hb.stamp !== stampRef.current || pathMoved || hb.unseen > unseenRef.current) refetch();
        coop = !!stageIdRef.current && hb.team.some((t) => t.id !== meIdRef.current && t.online && t.viewingStageId === stageIdRef.current);
      } catch (err) {
        if (isSessionError(err)) return endedRef.current((err as ApiError).code);
      }
      if (!cancelled) {
        const next =
          document.visibilityState !== 'visible'
            ? HEARTBEAT_HIDDEN_MS
            : waitingRef.current
              ? HEARTBEAT_WAITING_MS
              : coop
                ? HEARTBEAT_COOP_MS
                : HEARTBEAT_VISIBLE_MS;
        timer = window.setTimeout(beat, next);
      }
    };
    timer = window.setTimeout(beat, visible ? 1_500 : HEARTBEAT_HIDDEN_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [token, visible, refetch, stampRef, stageIdRef, unseenRef, waitingRef, modeRef, endedRef, meIdRef]);

  // ---- Messages ----
  const [acked, setAcked] = useState<Set<string>>(() => new Set());
  const [inboxOpen, setInboxOpen] = useState(false);
  const unseen: PlayerMessage[] = useMemo(() => (data?.messages ?? []).filter((m) => !m.seenAt && !acked.has(m.id)).reverse(), [data?.messages, acked]);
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

  // ---- Acting on the open stage ----
  const backToBoard = useCallback(() => {
    // Leaving mid-solve (e.g. before tapping Continue) just drops the held screen.
    const p = pendingSolve.current;
    if (p) {
      window.clearTimeout(p.timer);
      pendingSolve.current = null;
      setHolding(null);
    }
    if (mode === 'board') setOpenId(null);
    refetch();
  }, [mode, setOpenId, refetch]);

  const act = useCallback(
    async (action: string, payload?: unknown): Promise<ActResult> => {
      if (!current) return { ok: false, error: 'stale_stage' };
      try {
        const r = await playerApi.act(token, current.id, action, payload);
        if (r.ok && r.already && r.solved && !r.solvedByMe && !pendingSolve.current) {
          // Beaten to it by a teammate.
          toast({ title: r.solvedBy === 'gm' ? 'This one was skipped for you' : `${String(r.solvedBy)} already solved this one`, body: 'Back to the board.', tone: 'success' });
          backToBoard();
          return { ...r, solved: false };
        }
        if (!r.ok && (r.error === 'stale_stage' || r.error === 'waiting')) {
          toast({ title: 'This challenge changed', body: 'Loading the latest version…', tone: 'info' });
          refetch();
        }
        if (r.nudge) refetch();
        if (r.solved && !pendingSolve.current) {
          const stage = current;
          const seconds = typeof r.solvedInSeconds === 'number' ? r.solvedInSeconds : null;
          // Stages call complete() after their own animation; the timer is the safety net —
          // except for stages that wait for the player to tap Continue.
          const waits = !!stageModule(stage.type)?.holdsSolve;
          pendingSolve.current = { stage, seconds, timer: waits ? 0 : window.setTimeout(() => showSolved(stage), 4_000) };
          setHolding(stage);
        }
        return r;
      } catch (err) {
        if (isSessionError(err)) endedRef.current((err as ApiError).code);
        else if (err instanceof ApiError && err.code === 'network') toast({ title: 'Connection lost', body: 'Check your connection and try again.', tone: 'error' });
        throw err;
      }
    },
    [current, token, toast, refetch, showSolved, endedRef, backToBoard],
  );

  // Uses the stage saved with the solve, so it still works if the screen data moved on meanwhile.
  const complete = useCallback(() => {
    const p = pendingSolve.current;
    if (p) showSolved(p.stage);
  }, [showSolved]);

  const next = useCallback(() => {
    setSolved(null);
    setHolding(null);
    if (mode === 'board') setOpenId(null);
    void qc.invalidateQueries({ queryKey: ['player-state', token] });
  }, [qc, token, mode, setOpenId]);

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
  const stage = solved?.stage ?? holding ?? (shown.status === 'playing' ? shown.stage : null);
  const onBoard = mode === 'board' && !preview;
  const titleOf = (id: string | null) => (id ? board?.items.find((x) => x.id === id)?.title ?? null : null);

  return (
    <>
      <header className={s.header}>
        <div className={s.brand}>
          {onBoard && stage ? (
            <Button variant="ghost" size="sm" icon={<ArrowLeft />} onClick={backToBoard} className={s.backBtn}>
              Board
            </Button>
          ) : (
            <>
              <Emblem className={s.emblem} />
              <span>{shown.game.title}</span>
            </>
          )}
        </div>
        <div className={s.stagePillWrap}>
          {onBoard && board && shown.status !== 'waiting' ? (
            <span className={s.stagePill}>
              <b>{board.solved}</b>
              {board.total != null ? <> / {board.total}</> : null} solved
            </span>
          ) : (
            stage &&
            stage.number != null && (
              <span className={s.stagePill}>
                Stage <b>{stage.number}</b>
                {stage.total != null && <> / {stage.total}</>}
              </span>
            )
          )}
        </div>
        <div className={s.headerActions}>
          {!preview && <TeamAvatars members={members} titleOf={titleOf} />}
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
              { heading: preview ? shown.player.displayName : `${shown.player.displayName} · ${shown.team.name}` },
              preview ? { label: 'Close preview', icon: <Eye />, onSelect: () => window.close() } : { label: 'Sign out', icon: <LogOut />, onSelect: signOut },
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
        <StageHost
          key={stage.id}
          game={shown.game}
          stage={stage}
          act={act}
          complete={complete}
          preview={preview}
          teammatesHere={members.filter((m) => !m.me && m.online && m.viewingStageId === stage.id).map((m) => m.displayName)}
        />
      ) : shown.status === 'waiting' ? (
        <Waiting team={{ ...shown.team, members }} note={shown.game.waitingNote} />
      ) : shown.status === 'board' ? (
        <ThemedBoard game={shown.game} fallback={<Board board={shown.board} members={members} me={shown.player} teamName={shown.team.name} onOpen={setOpenId} />}>
          {(ThemeBoard) => (
            <ThemeBoard board={shown.board} members={members} me={shown.player} teamName={shown.team.name} title={shown.game.title} config={shown.game.themeConfig ?? {}} onOpen={setOpenId} />
          )}
        </ThemedBoard>
      ) : shown.status === 'complete' ? (
        <Completion {...shown.complete} board={shown.board} teamName={shown.team.name} />
      ) : shown.status === 'preview_done' ? (
        <PreviewDone title={shown.stage?.title} />
      ) : shown.status === 'empty' ? (
        <EmptyGame />
      ) : null}

      {solved && <SolvedOverlay seconds={solved.seconds} onContinue={next} preview={preview} toBoard={onBoard} />}
      {!preview && !solved && <MessageQueue messages={unseen} onAck={ack} />}
      {!preview && <InboxDialog open={inboxOpen} onOpenChange={setInboxOpen} messages={shown.messages} />}
    </>
  );
}
