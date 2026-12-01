import { Eye, Users } from 'lucide-react';
import { Suspense, useEffect } from 'react';
import { stageModule } from '../stages/registry';
import { themeModule } from '../themes/registry';
import type { ActResult } from '../stages/types';
import { CenteredSpinner, Markdown } from '../ui';
import type { GameInfo, StageState } from './api';
import { HintsButton } from './Messages';
import s from './player.module.css';

export function StageHost({
  game,
  stage,
  act,
  complete,
  preview,
  teammatesHere = [],
}: {
  /** The puzzle (for its theme's banner). Optional so older callers still work. */
  game?: GameInfo;
  stage: StageState;
  act: (action: string, payload?: unknown) => Promise<ActResult>;
  complete: () => void;
  preview: boolean;
  /** Teammates who have this same challenge open right now. */
  teammatesHere?: string[];
}) {
  const mod = stageModule(stage.type);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [stage.id]);

  if (!mod) {
    return (
      <main className={`${s.main} ${s.narrow}`}>
        <p>This stage uses a puzzle type this version of the site doesn’t know ({stage.type}).</p>
      </main>
    );
  }
  const { Player } = mod;
  const immersive = mod.chrome === 'immersive';
  // The theme can say where this challenge came from (the resident asking, the object it hid in).
  const Banner = game ? themeModule(game.theme).Banner : undefined;
  const banner = Banner && stage.placement && Object.keys(stage.placement).length > 0 ? (
    <Suspense fallback={null}>
      <Banner config={game?.themeConfig ?? {}} placement={stage.placement} title={stage.title} />
    </Suspense>
  ) : null;
  const body: string = typeof stage.view?.body === 'string' ? stage.view.body : '';

  return (
    <main className={[s.main, immersive ? s.immersive : s[mod.width]].join(' ')}>
      {immersive && banner}
      {!immersive && (
        <header className={s.stageHead}>
          {banner}
          <div className={s.eyebrow}>
            {stage.number != null ? `Stage ${String(stage.number).padStart(2, '0')}` : 'Stage'}
            {stage.isDraft && (
              <span className={s.draftTag}>
                <Eye size={11} style={{ display: 'inline', marginRight: 4, verticalAlign: -1 }} />
                Draft
              </span>
            )}
          </div>
          <h1 className={s.title}>{stage.title}</h1>
          {teammatesHere.length > 0 && (
            <div className={s.alsoHere}>
              <Users /> {teammatesHere.join(' & ')} {teammatesHere.length === 1 ? 'has' : 'have'} this open too
              {mod.coop ? ` — ${mod.coop.charAt(0).toLowerCase()}${mod.coop.slice(1)}` : '. Maybe split up?'}
            </div>
          )}
          {body && <Markdown className={s.body} text={body} />}
          {stage.hints.length > 0 && (
            <div className={s.hintsRow}>
              <HintsButton hints={stage.hints} />
            </div>
          )}
        </header>
      )}
      <div className={s.content}>
        <Suspense fallback={<CenteredSpinner />}>
          <Player
            stage={stage}
            view={stage.view}
            act={act as never}
            complete={complete}
            preview={preview}
          />
        </Suspense>
      </div>
    </main>
  );
}
