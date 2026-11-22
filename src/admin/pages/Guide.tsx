import { STAGE_MODULES } from '../../stages/registry';
import { CardSection, Stack } from '../../ui';
import { PageHeader, StageIcon } from '../components/bits';
import s from '../admin.module.css';

export function Guide() {
  return (
    <>
      <PageHeader title="Guide" description="How the game works, and how to run it." />
      <Stack gap={16}>
        <CardSection title="Getting started">
          <div className={s.guide}>
            <ol>
              <li>
                <b>Add stages</b> under Stages. Each one starts as a <b>draft</b> — invisible to players.
              </li>
              <li>
                Configure it, then hit <b>Preview</b> to play it exactly as a player would (drafts included). Previews never affect real players.
              </li>
              <li>
                Flip it <b>Live</b> and drag it into place. Use <b>Duplicate</b> to reuse a stage with different settings.
              </li>
              <li>
                Create a <b>player</b> under Players with a username and key. Make a second one for whoever helps you playtest, and use{' '}
                <b>Reset all progress</b> on their page between runs.
              </li>
            </ol>
          </div>
        </CardSection>

        <CardSection title="How progress works">
          <div className={s.guide}>
            <p>
              A player is always on <b>the first live stage they haven’t solved</b>. That single rule makes everything safe to change mid-game:
            </p>
            <ul>
              <li>Insert a stage before where they are and it becomes their next stop.</li>
              <li>Switch a stage to draft and anyone on it moves to the next one; switch it back and they return.</li>
              <li>Reorder freely — already-solved stages stay solved wherever they move.</li>
              <li>
                Stuck player? On their page, <b>Skip — mark solved</b> moves them on, or <b>Reset this stage</b> wipes its timers and counters.
              </li>
            </ul>
            <p>Timing starts the moment a stage first appears on their screen and stops when it’s solved. “Active time” only counts while the game is open and visible.</p>
          </div>
        </CardSection>

        <CardSection title="Hints, notes and taunts">
          <div className={s.guide}>
            <p>
              Send one from Overview, Messages or a player’s page. It pops up on their screen within about 15 seconds if they’re playing, or the next
              time they open the game. <b>Hints</b> can be pinned to a stage, where they stay available under the title. You can see when each
              message was read.
            </p>
          </div>
        </CardSection>

        <CardSection title="Stage types">
          <div className={s.typeList}>
            {STAGE_MODULES.map((m) => (
              <div key={m.type} className={s.typeItem}>
                <StageIcon type={m.type} />
                <div className={s.guide}>
                  <b>{m.label}</b>
                  <p>{m.description}</p>
                </div>
              </div>
            ))}
          </div>
        </CardSection>

        <CardSection title="Why it can’t be cheated">
          <div className={s.guide}>
            <ul>
              <li>Answers, codes and future stages live only in the database. The browser only ever receives the current stage — never its answer.</li>
              <li>Every guess is checked on the server and rate-limited, so brute-forcing a text answer is hopeless.</li>
              <li>Coin flips and passcodes are generated server-side with cryptographic randomness after the guess arrives.</li>
              <li>Runner scores are recomputed on the server by replaying the run’s inputs; edited game code or fake scores are rejected.</li>
              <li>Button clicks must land where the server expects the button to be, and synthetic clicks are ignored.</li>
              <li>The wall of words is drawn on a canvas from an obfuscated stream — nothing to select, search or copy.</li>
              <li>One device at a time: signing in elsewhere kicks the previous device off, and you can see every device on their page.</li>
            </ul>
          </div>
        </CardSection>

        <CardSection title="Updating the database">
          <div className={s.guide}>
            <p>
              When new puzzle types are added to the code, run the latest <code>supabase/setup.sql</code> in the Supabase SQL Editor. It’s safe to run
              any number of times and never deletes data.
            </p>
          </div>
        </CardSection>
      </Stack>
    </>
  );
}
