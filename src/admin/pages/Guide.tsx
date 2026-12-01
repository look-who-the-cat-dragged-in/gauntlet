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
                <b>Teams → New team</b> for the real players (keep <b>Wait for everyone</b> on), and a <b>playtest team</b> for trial runs.
              </li>
              <li>
                <b>New player</b> for each person, on their team. Each gets their own username and key — use <b>From ducks</b> to spell a key out of
                duck colours.
              </li>
              <li>
                <b>Stages → Add stage</b>. New stages are <b>drafts</b>; configure, hit <b>Preview</b>, then flip them <b>Live</b>.
              </li>
              <li>
                Check the <b>Time budget</b> at the top of Stages, then play it through with the playtest team and compare.
              </li>
              <li>
                <b>Puzzles → your puzzle → The finale</b>: drop the pin where the prize is hidden. It’s revealed only when a team has solved everything.
              </li>
            </ol>
          </div>
        </CardSection>

        <CardSection title="Several puzzles at once">
          <div className={s.guide}>
            <ul>
              <li>
                <b>Puzzles → New puzzle</b> makes a separate puzzle — its own stages, theme, finish screen and hidden prize. Make one per family team.
              </li>
              <li>
                Every <b>team plays exactly one puzzle</b> (pick it when you create the team; move it later from the team’s settings). Teams on different
                puzzles never see each other’s challenges.
              </li>
              <li>
                The <b>switcher</b> at the top of the sidebar chooses which puzzle the <b>Stages</b> page edits. Overview and Teams show everyone, grouped by
                puzzle.
              </li>
              <li>
                <b>Copy to “…”</b> (a stage’s ⋯ menu) reuses a challenge in another puzzle. <b>New puzzle → Start from a copy</b> duplicates a whole puzzle —
                but never its prize location.
              </li>
              <li>
                <b>Themes:</b> <i>Classic</i> is the card board. <i>Island life</i> turns each challenge into a resident asking for a favour — build the
                residents under the puzzle’s settings, then on each stage pick who asks and what it builds. <i>Escape room</i> puts each challenge inside an
                object; every checkpoint on the Stages page starts the next floor up.
              </li>
              <li>
                New island and escape puzzles can start with a <b>starter set</b> of challenges (as drafts), already placed. Replace the placeholder answers
                and photos before going live.
              </li>
            </ul>
          </div>
        </CardSection>

        <CardSection title="How team play works">
          <div className={s.guide}>
            <ul>
              <li>
                <b>Progress belongs to the team.</b> Whoever solves a challenge solves it for everyone on it, and the board shows who did it.
              </li>
              <li>
                <b>The board</b> (Settings → Board mode) shows every live stage in the team’s current <b>section</b> at once, so teammates can split them
                up. Mark a stage as a <b>checkpoint</b> (in its editor) to start a new section: nothing from it down opens until everything above is
                solved. Good for saving the In sync finale for last.
              </li>
              <li>
                <b>The gate:</b> with “Wait for everyone” on, nothing unlocks until every player on the team has signed in once — so nobody can start
                before their teammate has opened their box. The clock starts when it opens.
              </li>
              <li>
                <b>Guess limits are shared</b> by the team (two people guessing doesn’t double the rate) — the way to go faster is to split up. Button
                marathon, coin flips and the perfect circle are the exception: both can work them at once.
              </li>
              <li>
                Each person can be signed in on one device at a time. You always see who’s on what: on Overview, the team page, and in the message
                composer.
              </li>
              <li>
                Change anything mid-game: insert, reorder or toggle stages and the board updates within seconds. On a team’s page,{' '}
                <b>Skip — mark solved</b> moves them on and <b>Reset this stage</b> wipes one stage’s state.
              </li>
            </ul>
          </div>
        </CardSection>

        <CardSection title="Taunts, hints and notes">
          <div className={s.guide}>
            <p>
              <b>Send one now</b> from Overview, Messages, or a team or player page — to one person, a whole team, or everyone. Each recipient shows
              what they’re on right now, so you can aim it. Tokens are filled in per person: <code>{'{player}'}</code> their name,{' '}
              <code>{'{teammate}'}</code> the others on their team, <code>{'{team}'}</code>, <code>{'{solved}'}</code>, <code>{'{remaining}'}</code>,{' '}
              <code>{'{percent}'}</code>.
            </p>
            <p>
              <b>Script them ahead of time</b> in a stage’s editor: “when <i>someone</i> (or a specific player) <i>opens it</i> / <i>has had it open
              for N minutes</i> / <i>pushes the team’s tries to N</i> / <i>solves it</i>, send <i>them</i> (or the whole team) this.” Each fires once
              per person or once per team. Extra tokens: <code>{'{who}'}</code> who set it off, <code>{'{minutes}'}</code>, <code>{'{tries}'}</code>.
              Resetting a team lets them fire again.
            </p>
          </div>
        </CardSection>

        <CardSection title="Timing it right">
          <div className={s.guide}>
            <p>
              Every stage type estimates how long one person needs (luck-based ones also give an unlucky case). The <b>Time budget</b> on the Stages
              page schedules them across a team of two, section by section, and warns when something blows the budget or depends heavily on luck.
              Override any estimate in the stage’s <b>Team play</b> card, or click <b>Use this</b> to adopt the time measured in playtests.
            </p>
          </div>
        </CardSection>

        <CardSection title="Playtesting">
          <div className={s.guide}>
            <ul>
              <li>Playtest teams are left out of “everyone” messages and real stats, and are listed separately.</li>
              <li>
                Between runs, <b>Reset progress</b> on the team’s page. Turn on <b>Full dress rehearsal</b> to also sign everyone out and bring back
                the “waiting for your teammate” screen.
              </li>
              <li>Move people between teams any time (their personal history comes with them).</li>
              <li>
                <b>Preview</b> on any stage plays it as a hidden one-person team. For In sync, a team of one passes with a single press — use a
                two-person playtest team to try it for real.
              </li>
            </ul>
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
                  {m.coop && <p style={{ color: 'var(--text-3)' }}>Together: {m.coop}</p>}
                </div>
              </div>
            ))}
          </div>
        </CardSection>

        <CardSection title="Why it can’t be cheated">
          <div className={s.guide}>
            <ul>
              <li>Answers, codes, future sections and the finale live only in the database. The browser only ever gets what the team can see right now.</li>
              <li>Every guess is checked on the server and rate-limited per team, so brute-forcing is hopeless.</li>
              <li>Coin flips and passcodes are generated server-side with cryptographic randomness after the guess arrives.</li>
              <li>Runner scores and circle scores are recomputed on the server from the raw input; edited game code or fake scores are rejected.</li>
              <li>Button clicks must land where the server expects the button to be, and synthetic clicks are ignored.</li>
              <li>The wall of words is drawn on a canvas from an obfuscated stream — nothing to select, search or copy.</li>
              <li>
                Honest limit: the In sync press time comes from the phone (after syncing its clock with the server), so someone who rewrote the page
                could fake it. Nobody at Christmas dinner is doing that.
              </li>
            </ul>
          </div>
        </CardSection>

        <CardSection title="Updating the database">
          <div className={s.guide}>
            <p>
              When the code changes, run the latest <code>supabase/setup.sql</code> in the Supabase SQL Editor. It’s safe to run any number of times,
              never deletes data, and upgrades older games in place (players from before teams each land on their own playtest team).
            </p>
          </div>
        </CardSection>
      </Stack>
    </>
  );
}
