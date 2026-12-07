import { AnswerBox, Callout, type PlayerStageProps } from '../../sdk';
import type { SkeletonView } from './index';

/**
 * What the player sees. `view` comes from game.view_skeleton; `act` calls
 * game.act_skeleton. Call `complete()` once the stage is solved — the host
 * then shows the "solved" moment and moves the team on.
 */
export default function SkeletonPlayer({ view, act, complete }: PlayerStageProps<SkeletonView>) {
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <p>{view.prompt}</p>
      {view.hint && <Callout>Hint: {view.hint}</Callout>}
      <AnswerBox submit={(value) => act('guess', { value })} onSolved={complete} placeholder="Type the word" autoFocus />
    </div>
  );
}
