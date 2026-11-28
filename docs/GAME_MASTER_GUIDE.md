# Game master guide

Everything here is also under **Guide** in the control panel.

## Teams

Every player belongs to a **team**, and **progress belongs to the team**. Whoever solves a challenge solves it for everyone on the team; the board shows who did it. A team of one plays solo.

- **Teams → New team.** Name it. Choose whether to **wait for everyone** and whether it's a **playtest** team.
- **New player** puts a person on a team (or creates a team for them). Every person has their own username and key, so you always know who is signed in and what they're on.
- **Move a player here** (on a team's page) regroups people at any time. Their personal history moves with them; the team's progress stays with the team.

### The gate: “wait for everyone”

With this on, a team's challenges stay locked until **every member has signed in at least once**. The first person in sees *“Waiting for …”* (plus the note from Settings) and the page unlocks by itself the moment the last teammate signs in. The team's clock starts then.

Use it to make sure nobody can start before both presents are open.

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

**Settings → The finale**: click the spot on the satellite map, or paste coordinates (Google Maps: right-click → click the numbers). Add a heading and a note (tokens work), and choose whether to show an *Open in Google Maps* button.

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

## Settings

- Title, tagline and a note under the sign-in form.
- **How it's played:** board or path, target time, and the note on the waiting screen.
- **The finale:** the prize location, heading, note and map link.
- The finish screen's headline, message (tokens work) and an optional image.
- Show stage numbers, and whether to show the total.
- Default guesses per minute for answer-style stages.
- **Reset everyone's progress** (asks you to type RESET).
