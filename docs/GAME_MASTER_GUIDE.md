# Game master guide

Everything here is also under **Guide** in the control panel.

## The one rule

A player is always on **the first live stage they haven't solved**. That makes the game safe to change while someone is playing:

- **Insert** a stage before where they are → it becomes their next stop.
- Switch a stage to **draft** → anyone on it moves to the next live stage. Switch it back → they return.
- **Reorder** freely. Solved stages stay solved wherever they move. After a change, the control panel tells you if anyone's current stage moved.
- **Delete** asks for confirmation and removes the stage, its photos and everyone's progress on it, permanently.

New stages start as **drafts**: invisible to players until you flip them live.

## Testing

- **Preview** (on any stage, drafts included) opens the real game in a new tab as a hidden preview player pinned to that stage. It goes through exactly the same server checks as a real player, and never affects anyone.
- For full run-throughs, create a test player. On their page, **Reset all progress** puts them back at stage 1.
- On a player's page each stage shows how long it took (first opened → solved), active time (only while the game was open and visible), tries, and live state — e.g. their current passcode (hover to reveal).

## Helping (or tormenting) a player

- **Messages** — hints, notes and taunts. They pop up on the player's screen within about 15 seconds if they're playing, otherwise next time they open the game. Hints can be pinned to a stage so they stay available under its title. You can see when each one was read.
- **Skip — mark solved** on a player's stage moves them on. **Mark unsolved** sends them back.
- **Reset this stage** wipes one stage's state for one player (timers, counters, streaks, codes).
- **Sign out everywhere** and **Change key** are on the player's page. Changing a key also clears a sign-in lockout (10 wrong keys in 15 minutes locks a username for a while). Failed keys are logged, so you can watch them get close.
- **Devices** on a player's page lists every sign-in. Only one device can be signed in at a time; a new sign-in kicks the old one — two different devices in quick succession may mean they shared their key.

## Stage types

### Answer
Instructions, optional photos (players can open them full screen and zoom right in), and a typed answer.
- **Text** — any of several accepted answers. Toggles for ignoring capitals, spaces and punctuation.
- **Number** — exact, or anywhere in a range (for things like distances). Players can type `5.12 mi` or `75,192`; the first number counts.
- **Time** — exact or a range (for things like splits). Players can answer `7:32`, `0:07:32` or `452`.
- **Test an answer** shows exactly what the server would accept.
- **Guesses per minute** caps brute force. Leave blank for the default in Settings.

Templates: *Photo hunt*, *Number lookup*, *Time lookup*, *Identify from photos*, *Riddle*. They're all the same type with different starting settings.

### Wall of words
Thousands of random words (or your own pasted text); “What is word #N?”. The editor shows the target word, roughly how long counting takes, and how long blind guessing would take at your guesses-per-minute limit — keep the limit low, because words repeat. The wall is drawn on a canvas from a scrambled stream, so it can't be selected, searched, copied or read from the page source.

### Solitaire chess
Every move must capture; pieces move as in chess; pawns capture diagonally upward; finish with one piece. Build the board by clicking squares, or **Generate** a puzzle that's solvable by construction. **Check solvability** counts the distinct solutions (fewer = harder) and can show you one. The server replays the moves against the rules, so any valid solution works.

### Runner
An endless runner: jump and duck to hit a target score in one run. Pick a **theme** (purely cosmetic) and a **difficulty** (Relaxed / Classic / Brutal, or fine-tune every physics value). The editor shows how long a perfect run to the target takes. The browser only records key presses; the server replays them through the same simulation and computes the score itself, so modified game code, fake scores and sped-up clocks are rejected. The game pauses when the tab is hidden.

### Passcode
Brute-force a random numeric code.
- **Fixed** — N digits, re-rolled automatically every interval you set.
- **Player chooses** — a list of locks (digits + time limit). Each round gets a fresh code; when time runs out they choose again.
- **Guesses per minute** is enforced by the server. The odds panel shows the chance per round and expected time at a pace you choose.

### Coin flip streak
Call heads or tails; the server flips with cryptographic randomness after the call. N correct in a row solves it. The odds panel shows the chance of any given run, expected flips, lucky/typical/unlucky percentiles and real-time estimates. A minimum gap between flips stops scripted spamming.

### Button marathon
Click a button N times. It jumps somewhere new (always fully on screen) after every click. Options: fixed or random size per click, and whether progress survives leaving the page. Every click must land where the server expects the button to be; synthetic/scripted clicks and keyboard activation don't count; clicks faster than the cap are rejected.

### Interlude
A message page between puzzles — progress updates, taunts, breathers. Supports tokens: `{player}` `{solved}` `{total}` `{remaining}` `{percent}` `{number}`. Solved by pressing the button.

## Settings

- Title, tagline and a note under the sign-in form.
- The finish screen's headline, message (tokens work) and an optional image.
- Show stage numbers, and whether to show the total (“Stage 4 / 12”) — off keeps them guessing.
- Default guesses per minute for answer-style stages.
- **Reset everyone's progress** (asks you to type RESET).
