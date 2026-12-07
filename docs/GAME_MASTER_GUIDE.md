# Game master guide

Everything here is also under **Guide** in the control panel.

## Puzzles (several at once)

One site can run **several puzzles at the same time** — one per team, say — each with its own challenges, look, finish screen and hidden prize.

- **Puzzles → New puzzle.** Name it (only you see the name), pick a **style**, and optionally start from the style's **starter challenges** or a **copy** of another puzzle (stages come across as drafts; the prize location never does).
- **Every team plays exactly one puzzle.** Choose it when you make the team; move a team later from its settings (what they did in the old puzzle is kept if you move them back).
- The **switcher** at the top of the sidebar picks which puzzle the **Stages** page edits. **Overview** and **Teams** show everyone, grouped by puzzle.
- A stage's **⋯ → Copy to “…”** reuses a challenge in another puzzle.
- **Settings** is now just the site-wide bits (sign-in screen, default guess limit). Each puzzle's title, style, finish screen and **finale** are on its own page under **Puzzles**.
- **When it's over, Archive it** (on its page). Archived puzzles leave the puzzle list and switcher but keep everything; find them under **Library → Previous puzzles** (bottom of the sidebar) to restore, or to copy as next year's starting point.

### Styles

A puzzle's **style** decides how its board looks — never its answers. Styles are plugins: **Library → Styles** lists every one installed. The built-in ones:

| Style | What players see | What you set up |
| --- | --- | --- |
| **Classic** | A board of challenge cards (or one stage at a time in path mode). | Nothing extra. |
| **Island life** | A little island. Each challenge is a **resident** with a “!” over their head; tap them and they explain what's wrong. Solving it gives them a heart, can **build something** on the island (a lighthouse, a hot tub, a rocket…) and fills the **happiness meter**. Challenges nobody asks for go on the notice board. | Under the puzzle: the island's name, sky and **residents** (build each one from parts — hair, face, outfit, accessories — or give them a **photo face**). On each stage: **who asks**, what they say, what they say afterwards, and what it builds. |
| **Escape room** | A locked building, one **floor** per section. Each challenge hides inside an **object** in the room (a safe, a painting, the espresso machine…); inspect it, solve it, and once the room is clear the door opens to the next floor. Later floors stay secret until they're reached. | Under the puzzle: the building and its **floors** (name, room style, arrival line). On each stage: the **object**, its name, what's written on it, and where it stands (click in the room). **Checkpoints** on the Stages page start each new floor. |

Some styles require settings (island and escape puzzles are always played as a board; the island always shows the stage total). Those switches are locked on the puzzle's page.

## Teams

Every player belongs to a **team**, and **progress belongs to the team**. Whoever solves a challenge solves it for everyone on the team; the board shows who did it. A team of one plays solo.

- **Teams → New team.** Name it. Choose whether to **wait for everyone** and whether it's a **playtest** team.
- **New player** puts a person on a team (or creates a team for them). Every person has their own username and key, so you always know who is signed in and what they're on.
- **Move a player here** (on a team's page) regroups people at any time. Their personal history moves with them; the team's progress stays with the team.

### The gate: “wait for everyone”

With this on, a team's challenges stay locked until **every member has signed in at least once**. The first person in sees *“Waiting for …”* (plus the note from Settings) and the page unlocks by itself the moment the last teammate signs in. The team's clock starts then.

Use it to make sure nobody can start before everyone is ready.

### Playtest teams

Playtest teams work exactly like real ones, but they're listed separately, left out of “message everyone”, and their times are kept apart from real players' stats (the Stages page shows them as *Playtests*).

Between trial runs, open the team and **Reset progress**. Tick **Full dress rehearsal** to also sign everyone out and bring back the waiting screen, so the next run starts exactly like Christmas morning.

Players created before teams existed were each put on their own playtest team when the database was upgraded.

## Board or path

**Settings → How it's played**:

- **Board — work in parallel** (default). The team sees every live stage in its current **section** at once, picks them in any order and splits them up. Each card shows who solved it, and who is on it right now.
- **Path — one at a time.** Everyone on the team is on the same stage: the first live stage the team hasn't solved.

### Sections and checkpoints

Mark a stage as a **checkpoint** (in its editor, *Team play* card) and it starts a new **section**. Nothing from a checkpoint down appears until everything above it is solved. On the Stages page each section has a divider.

Typical use: a welcome page as section 1, all the puzzles in section 2, and the two-person **In sync** finale alone in section 3.

### Changing things mid-game

The board is recomputed on every request, so you can change anything while they play:

- **Insert** a stage → it appears on the board (or becomes the next stop, in path mode).
- **Draft** a stage → it disappears. Make it live again and it comes back.
- **Reorder** freely; solved stages stay solved.
- **Delete** asks for confirmation and removes the stage, its photos and everyone's progress on it, permanently.

New stages start as **drafts**: invisible to players until you flip them live.

## Fair play between teammates

- **Guess limits are shared by the team.** Two people guessing at once doesn't double the rate; the way to go faster is to split up.
- Some stages are built for working together: on the **button marathon** both people's clicks add up; on **coin flips**, **runner** and **circle** each person makes their own attempts and the first to succeed solves it for both.
- **In sync** needs everyone on the team on the stage at the same time.
- If a teammate solves the stage you're looking at, you get a toast and go back to the board.
- One device per person at a time; a new sign-in kicks the old one.

## Timing it

Every stage type estimates how long **one person** needs. Luck- and skill-based ones also give a bad-case time. The **Time budget** at the top of Stages:

- schedules the stages across the team, section by section (longest first, split across both people where the stage allows it);
- compares the total with your **target** (Settings → How it's played), and warns about stages that could run long or depend on rough guesses;
- shows the time measured in **playtests** next to each estimate. **Use this** adopts it.

Override any estimate in the stage's *Team play* card. Set your own on Answer stages: the time to find something in a photo is something only you know.

## Talking to them

### Send one now

From **Overview**, **Messages**, or a team or player page. Pick one person, a whole team, or everyone (playtest teams excluded). The composer shows what each person is on right now, and a **hint** can be pinned to the stage they're viewing.

Tokens are filled in per recipient: `{player}` their name, `{teammate}` the others on their team, `{team}`, `{solved}`, `{total}`, `{remaining}`, `{percent}`.

Messages pop up within about 15 seconds if they're playing, otherwise the next time they open the game. You can see when each one was read.

### Scripted taunts and hints

In a stage's editor, under **Scripted taunts & hints**, write messages ahead of time:

> When **someone / a specific player** **opens it / has had it open N minutes / takes the team's tries to N / solves it**, send **them / the whole team** this.

Each fires once per person or once per team. Extra tokens: `{who}` (who set it off), `{minutes}`, `{tries}`. **Re-arm** lets one fire again; resetting a team re-arms everything for that team.

## Running the game

- **Overview** shows every team: who's online, what each person is on, progress, and the live feed.
- On a **team's page**, each stage shows who solved it, when, how long it was open, person-time, each person's share, tries, and live state. **Skip — mark solved** moves them on; **Mark unsolved** brings it back; **Reset this stage** wipes its timers, counters, streaks and codes.
- On a **player's page**: their sign-ins and devices, failed keys (watch them get close), **Sign out everywhere** and **Change key**. Changing a key clears a sign-in lockout (10 wrong keys in 15 minutes locks a username for a while).

## Testing

- **Preview** (on any stage, drafts included) opens the real game in a new tab as a hidden one-person team pinned to that stage. It goes through the same server checks as a real player and never affects anyone. (In sync passes with a single press for a team of one; use a two-person playtest team to test it properly.)
- For full run-throughs, use a playtest team and **Reset progress** between runs.

## The finale

**Puzzles → (the puzzle) → The finale** — every puzzle has its own: click the spot on the satellite map, or paste coordinates (Google Maps: right-click → click the numbers). Add a heading and a note (tokens work), and choose whether to show an *Open in Google Maps* button.

The coordinates are never sent to a browser until that team has solved everything. The finish screen shows them in decimal and in degrees/minutes/seconds, with a copy button, and who solved what.

## Stage types

### Answer
Instructions, optional photos (players can open them full screen and zoom right in), and a typed answer.
- **Text** — any of several accepted answers. Toggles for ignoring capitals, spaces and punctuation.
- **Number** — exact, or anywhere in a range (for things like distances). Players can type `5.12 mi` or `75,192`; the first number counts.
- **Time** — exact or a range (for things like splits). Players can answer `7:32`, `0:07:32` or `452`.
- **Test an answer** shows exactly what the server would accept.
- **Guesses per minute** caps brute force. Leave blank for the default in Settings.

Templates: *Photo hunt*, *Number lookup*, *Time lookup*, *Identify from photos*, *Riddle*.

### Trivia quiz
Multiple-choice questions answered all at once; pass mark of N correct. Choose whether a failed attempt shows only the score or which questions were wrong. The *Marvel trivia* template is a 12-question MCU quiz to start from. The correct answers never leave the server.

### Not a robot
A fake “I'm not a robot” check. Each round shows your photos (or one photo cut into tiles) and asks players to select every match. Several rounds in a row; optionally a miss sends them back to round 1.

### Perfect circle
Draw a circle freehand in one stroke and score at least N%. The server re-scores the raw stroke itself. 90% is a fair challenge, 95% is hard, 98% is brutal.

### Pin the spot
Photos of a place; players drop a pin on a map and must land within a radius (presets from 50 m to 1 mile). Optional hot/cold distance after a miss. Teammates see each other's pins. Set the starting view (King George by default).

### In sync
Everyone on the team presses one button at the same moment, within your tolerance (e.g. 100 ms). Several rounds in a row if you like. Each phone syncs its clock with the server first; the result says who was early and by how much. The editor shows the odds at each tolerance.

### Wall of words
Thousands of random words (or your own pasted text); “What is word #N?”. The editor shows the target word, roughly how long counting takes, and how long blind guessing would take at your guesses-per-minute limit. Keep the limit low, because words repeat. The wall is drawn on a canvas from a scrambled stream, so it can't be selected, searched, copied or read from the page source.

### Solitaire chess
Every move must capture; pieces move as in chess; pawns capture diagonally upward; finish with one piece. Build the board by clicking squares, or **Generate** a puzzle that's solvable by construction. **Check solvability** counts the distinct solutions (fewer = harder) and can show you one. The server replays the moves against the rules, so any valid solution works.

### Runner
An endless runner: jump and duck to hit a target score in one run. Pick a **theme** (cosmetic) and a **difficulty** (Relaxed / Classic / Brutal, or fine-tune every physics value). The browser only records key presses; the server replays them through the same simulation and computes the score itself, so modified game code, fake scores and sped-up clocks are rejected. The game pauses when the tab is hidden.

### Passcode
Brute-force a random numeric code.
- **Fixed** — N digits, re-rolled automatically every interval you set.
- **Player chooses** — a list of locks (digits + time limit). Each round gets a fresh code; when time runs out they choose again.
- **Guesses per minute** is enforced by the server for the whole team. The odds panel shows the chance per round and expected time.

### Coin flip streak
Call heads or tails; the server flips with cryptographic randomness after the call. N correct in a row solves it. Each teammate has their own streak; the board shows the team's best. The odds panel shows expected flips and lucky/typical/unlucky percentiles. A minimum gap between flips stops scripted spamming.

### Button marathon
Click a button N times. It jumps somewhere new after every click. Teammates' clicks add up. Options: fixed or random size per click, and whether progress survives leaving the page. Every click must land where the server expects the button to be; synthetic clicks and keyboard activation don't count; clicks faster than the cap are rejected.

### Page
A plain page: text (with **bold**, *italic*, links and lists), optional photos, and a button. Good for a welcome, instructions or a breather.

### Interlude
A message page between puzzles: progress updates, taunts, breathers. Supports tokens: `{player}` `{teammate}` `{team}` `{solved}` `{total}` `{remaining}` `{percent}` `{number}`. Solved by pressing the button.

### Put them in order
Shuffled cards (posters, photos, anything) to put back in the right order — e.g. films **by the date you watched them**, with a link to your Letterboxd diary. On a phone they tap two cards to swap them (or use the arrows). The right order never leaves the server; after each try they learn how many are in place (or which, or just right/wrong).

### Match-up
Pair each card on the left with one on the right: **Matchmaker** (“Valentine’s Day is coming and everyone’s single”), **Santa’s mix-up** (whose present is whose), quotes to people… Cards can have photos or an island resident's look. They learn how many pairs are right (or which).

### Connections
Sixteen words, four secret groups of four, colour-coded by difficulty. “One away…” when three of four share a group; run out of mistakes and the board resets.

### Mini crossword
Type answers straight into a grid in the editor; numbers appear by themselves, and you write the clues. The team's letters save as they type. *Check* tells them how many squares (or which) are wrong.

### Over / under
A streak game: “Fig bars — over or under 12.5 ingredients?” (or head-to-head: which has more?). Ten in a row to win; a miss resets the streak. Ships with **36 everyday foods** and their ingredient counts. Rule: each ingredient on the label counts once; anything in brackets belongs to the ingredient before it. Every item has its own **margin** so a slightly different box in your pantry can never flip an answer. ✓ items were matched against a published label while building; the rest come from the usual label — glance at the box if you want to be sure. Paste your own list (“Name, number”) for any other subject.

### Decisions
You're the boss: people bring problems one at a time, each choice moves a few meters (morale, budget…). Survive the run with the goal meter high enough. The starter deck is office life — rewrite it with Dad's stories. Effects stay hidden until a choice is made.

### Find it
Upload photos with something (or someone) hidden in them and **paint over** where it is; zoom in to paint something tiny. Players pinch to zoom and tap when they spot it. Taps within one cell count.

### The lineup
A row of fidgeting people; one keeps **scratching**. Find them — each round is subtler, and a wrong guess resets the streak. If the puzzle's style has characters (island residents, say), use them as suspects.

### Seat finder
A packed train / restaurant / park where people keep standing up and someone immediately sits back down. Tap seats the instant they're free to save them for the whole party, before time runs out; levels get busier. Each level can hide **odd spots** — not seats, but… you *could* sit there (a slab by the trees, the step by the door). Every claimed seat is re-checked on the server against the same timetable.

### Catch
Glowing specks blink in and out; tap them before they vanish. Optional decoys cost a point. Ships as “collect the astrophage”; rename it to anything.

### Espresso
Dial in a shot: fill the beans and the water (again and again), set the grind and dose, tamp (hold), lock in, pull. Each team's machine has a hidden sweet-spot grind; the pressure gauge and the taste (sour = too coarse, bitter = too fine) give it away. You can see each team's sweet spot on the stage's live panel.

### Unload the truck
A pickup bed heaped with uniquely shaped rocks. Drag every one onto the ground (or tap a rock, then the ground), then send the truck back. Teammates' rocks add up. Look out for Dwayne.

### Trivia quiz · reading material
Any quiz can now carry a **PDF** (e.g. the rulebook for a certain woodland board game) for players to open from the stage — the **Read the rulebook** template is set up for exactly that.

## Settings

Site-wide:
- Title, tagline and a note under the sign-in form (everyone sees this before signing in).
- Default guesses per minute for answer-style stages.
- **Reset everyone's progress**, in every puzzle (asks you to type RESET).

Per puzzle (**Puzzles → the puzzle**):
- Name (yours), title and tagline (theirs), **style** and its setup (residents / floors).
- **How it's played:** board or path (unless the style decides), target time, the waiting-screen note, stage numbers and totals.
- The finish screen's headline, message (tokens work) and an optional image.
- **The finale:** the prize location, heading, note and map link.
- **Archive** it when it's over, **reset this puzzle's teams**, or **delete** the puzzle once no team plays it.
