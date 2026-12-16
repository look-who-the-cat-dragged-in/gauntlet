# Writing plugins

Everything players solve and everything they look at is a plugin:

| Plugin          | Folder                 | Decides                                         | Needs SQL? |
| --------------- | ---------------------- | ----------------------------------------------- | ---------- |
| **Puzzle type** | `src/stages/<type>/`   | What one challenge is, and whether it's solved  | Yes        |
| **Style**       | `src/themes/<id>/`     | How a puzzle's board looks; starter challenges  | No         |

The core (`src/player`, `src/admin`, `db/core`) knows nothing about any
particular plugin. It handles sign-in, teams, sections, timing, solve
bookkeeping, scripted messages, previews and the control panel, and calls
your hooks. Plugins are **discovered automatically** — there is no list to
edit — and `npm test` checks every installed plugin against the contract.

```
npm run new:stage my_type     # copies src/stages/_template → src/stages/my_type/
npm run new:theme my_style    # copies src/themes/_template → src/themes/my_style/
npm run dev                   # it shows up in the control panel straight away
npm test                      # contract + real-database checks for every plugin
```

Ids are lower-case letters, digits and `_` (2–31 characters, starting with a
letter). A plugin's id **must equal its folder name**. Folders starting with
`_` are ignored, so the templates never ship.

## Imports: the SDK

Plugins import from `src/sdk`, never from core folders:

| From                 | Use in                         | Gives you                                                                  |
| -------------------- | ------------------------------ | -------------------------------------------------------------------------- |
| `../../sdk/define`   | `index.ts`                     | `defineStage`, `defineTheme`, every contract type. No components.          |
| `../../sdk`          | `Player.tsx`, `Editor.tsx`, style components | The above, plus the UI kit, editor kit (`MarkdownField`, `ImageListEditor`, `Callout`…), `AnswerBox`, `Gallery`, `useCooldown`, `useRaf`, `shuffled`, format helpers, `mediaUrl`. |
| `../../sdk/map`      | anything needing a map         | `MapView` (Leaflet), `haversine`, `parseLatLng`, `fmtDistance`             |
| `../../sdk/avatar`   | anything drawing people        | `Avatar`, `AvatarBuilder`, `normalizeLook`, `randomLook`                   |

`index.ts` must stay light (it's loaded for every page); lazy-load your
components with `lazy(() => import('./Player'))`. The built-in plugins are
working examples of everything below.

---

## Puzzle types

```
src/stages/<type>/
  index.ts     export default defineStage({...})
  Player.tsx   what the player sees and does
  Editor.tsx   the control-panel form
  server.sql   view_ / act_ / live_ / meta_<type> — the only place answers are checked
```

### Config: public and secret

Every stage stores `{ public, secret }` JSON that your editor writes:

- **public** — safe to send to players, but they only ever see what your
  `view_<type>` returns.
- **secret** — never leaves the database except to the game master's editor.
  Answers, seeds, solutions.

### `defineStage({...})` — client hooks

| Field / hook          | Required | What it does                                                                                       |
| --------------------- | -------- | -------------------------------------------------------------------------------------------------- |
| `type`                | ✓        | Id; equals the folder name. Also the SQL suffix (`game.act_<type>`).                                |
| `label`, `description`, `icon`, `hue` | ✓ | How it appears in the control panel and the Library.                                   |
| `category`            | ✓        | Group in the *Add stage* picker: `words`, `logic`, `action`, `media`, `story` (or your own).        |
| `order`               |          | Sort order within the category.                                                                     |
| `version`, `author`   |          | Shown in the Library.                                                                               |
| `retired`             |          | Still plays and edits, but isn't offered for new stages. Retire instead of deleting.               |
| `chrome`              | ✓        | `'standard'`: the host shows title + instructions above you. `'immersive'`: you own the screen.     |
| `width`               | ✓        | `'narrow'` or `'wide'`.                                                                             |
| `hasBody`             | ✓        | Show the shared *Instructions* field (`public.body`) in the editor.                                 |
| `templates`           | ✓        | At least one ready-made config: `{ id, label, description, title, config: () => ({ public, secret }) }`. The first is the default. `config()` must return a fresh object each call. |
| `Player`              | ✓        | Lazy component, `PlayerStageProps<View>`.                                                           |
| `Editor`              | ✓        | Lazy component, `EditorProps<Public, Secret>`.                                                      |
| `summarize(config, meta)` | ✓    | One line for the Stages list (`"Answer: BOARD"`).                                                   |
| `issues(config, meta)`    |      | Problems that make it unsolvable; shown before going live.                                         |
| `estimate(config, meta)`  |      | Minutes for one person (feeds the time budget). Return `null` if you can't know.                   |
| `describeLive(live, now, names)` | | Turns `live_<type>` output into labelled facts on the team page.                             |
| `coop`                |          | One line on how a team works it together.                                                           |
| `holdsSolve`          |          | Your stage shows its own finished screen and calls `complete()` when the player taps Continue (e.g. Connections, so the last group can be read). Without it the host shows the solved screen ~4 s after the winning move even if `complete()` wasn't called. |

**`PlayerStageProps`**: `view` (from `view_<type>`), `act(action, payload)`
(calls `act_<type>`, returns its JSON), `complete()` (call once when solved —
the host shows the solved moment), `stage` (id, title, number), `preview`.
After the winning `act()` the host keeps your stage on screen until
`complete()` (or the safety timer), even if a teammate's view moves on.

**Phone-proofing.** Anything the game master types (choices, names, notes)
can be any length: give text `overflow-wrap: anywhere`, and use
`<Button wrap>` for buttons whose label comes from the config so long labels
grow taller instead of running off the screen. For drag-and-drop, capture the
pointer on a container that never unmounts (see `stages/rocks/Player.tsx`).

**`EditorProps`**: `value` / `onChange` (`{ public, secret }`), `meta` (from
`meta_<type>`), and `campaign` — the puzzle the stage is in, including
`campaign.cast`: characters the puzzle's style lends out (e.g. island
residents), so your editor can offer them without knowing which style is in use.

### `server.sql` — server hooks

All are optional except `act_`. Function names must end in your type.

```sql
-- What the player sees. Build it from public_config + team state. Never include an answer.
create or replace function game.view_<type>(p_stage uuid, p_player uuid) returns jsonb …

-- Handle an action. Return at least {"solved": bool}. Unknown actions:
-- {"ok": false, "error": "unsupported"}. Rate limited:
-- {"ok": false, "error": "rate_limited", "retryAfter": seconds}.
create or replace function game.act_<type>(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb …

-- Game-master-only live state for the team page (fed to describeLive).
create or replace function game.live_<type>(p_stage uuid, p_player uuid) returns jsonb …

-- Game-master-only facts about the config, computed server-side (fed to
-- summarize/issues/estimate as `meta` and to the editor). E.g. a word count of
-- a secret text the editor never downloads.
create or replace function game.meta_<type>(s game.stages) returns jsonb …
```

Helpers you can call (see `db/core/10_helpers.sql`):

| Helper | |
| --- | --- |
| `game.progress_state(player, stage)` / `set_progress_state(player, stage, jsonb)` | The team's shared state for this stage |
| `game.member_state(player, stage)` / `set_member_state(player, stage, jsonb)` | One person's state, kept inside the team's |
| `game.record_attempt(player, stage, value, correct, extra)` | Logs a guess and counts it |
| `game.attempt_wait(player, stage, per_minute)` / `game.attempt_limit(stage)` | Team-wide rate limiting |
| `game.check_answer(spec, input)` / `game.normalize_answer(value, spec)` | The answer matcher the *Answer* type uses |
| `game.render_tokens(text, player, stage)` | `{player}`, `{teammate}`, `{percent}`… |
| `game.log_event(player, stage, kind, data)` | Shows in the activity feed (`kind` like `<type>_something`) |
| `game.rand_seed()`, `game.hash_rand(seed, k, j)` (mirror of the SDK's `hashRand`), `game.epoch()` | Server-side randomness, replayable randomness, time |
| `game.fail(code)` | Raise a clean error |

**Anti-cheat rule:** anything the browser claims (a score, a time, a click)
must be re-checked here. For timed games, issue a seed from `act_` and replay
the player's inputs with a SQL mirror of your TypeScript simulation; see
`seatfinder` (`sim.ts` ↔ `game.seat_free`) and its parity test.

After changing SQL: `npm run db:bundle` (part of `npm run build`), then
re-run `supabase/setup.sql` in Supabase. Locally, restarting `npm run dev` is enough.

### What the host does for you

Locking stages until their section opens, team-wide solve bookkeeping and
timers, the solved screen, previews as a hidden one-person team, scripted
taunts and hints, the activity feed, attempts and counters, and media
upload/cleanup for any `media/…` path in your config.

---

## Styles

```
src/themes/<id>/
  index.ts      export default defineTheme<Config>({...})
  types.ts      your config and placement shapes (private to the folder)
  starters.ts   optional starter sets
  …             Board / Banner / editors, lazy-loaded from index.ts
```

A style is presentation only. It stores two free-form JSON blobs: the
puzzle's **config** (`theme_config` — an island's residents, an escape room's
floors) and each stage's **placement** (which resident asks for it, which
object hides it). Both are sent to players, so never put an answer in them.

| Field / hook | Required | What it does |
| --- | --- | --- |
| `id`, `label`, `description`, `icon`, `hue` | ✓ | Identity. `id` equals the folder name and is stored on each puzzle. |
| `order`, `version`, `author`, `retired` | | Picker order, Library details, retirement. |
| `defaultConfig()` | ✓ | A fresh config for a new puzzle (plain JSON). |
| `requires` | | Puzzle settings the style can't work without: `{ playMode: 'board', showStageTotal: true, showStageNumbers }`. The control panel applies and locks them, and repairs older puzzles. |
| `starters` | | Ready-made challenge lists offered by *New puzzle*: `{ id, label, description, stages: [{ type, template, title, placement, checkpoint? }] }`. Each becomes a draft. Unknown types are skipped. |
| `cast(config)` | | Characters other plugins can borrow: `[{ id, name, look?, photo? }]`. Stage editors see them as `campaign.cast`. |
| `Board` | | Replaces the default card board. Props: `board` (open challenges with placements, solved count, total), `members`, `me`, `teamName`, `title`, `config`, `onOpen(id)`. |
| `Banner` | | Shown above an open challenge. Props: `config`, `placement`, `title`. |
| `ConfigEditor` | | The style's settings on the puzzle page. `value` / `onChange`. |
| `PlacementEditor` | | Where one stage sits, on the stage editor. Props: `config`, `value` / `onChange`, `stageTitle`, `section` (0-based; e.g. an escape-room floor), and — optional, so older styles can ignore them — `stages` (every stage in the puzzle in play order, each `{ id, title, placement, live, current, section }`, so you can draw the neighbours; use `value` rather than the `current` entry's saved placement) and `onOpenStage(id)` (jump to another stage's editor; it saves this one first). |
| `describePlacement(config, placement, section)` | | One line for the Stages list. |

The `classic` style is the fallback for unknown or uninstalled styles, so it
must always exist and should stay plain.

---

## Rules of thumb

- **Encapsulation.** Nothing outside a plugin's folder imports from it. If
  two plugins need the same thing, it belongs in the SDK (`src/sdk`, backed by
  `src/stages/shared`, `src/ui`, `src/lib`). Plugins may talk to each other
  only through hooks like `cast`.
- **Content lives in plugins.** Inside jokes, example photos, names and
  starter sets go in templates and starters — never in core.
- **Retire, don't delete.** Old puzzles may still use a type or style. Set
  `retired: true`; it keeps working and drops out of the pickers.
- **Easter eggs** are welcome inside plugins (the island has a few). Keep the
  core plain.
- **Tests.** `tests/plugins.test.ts` runs every type's first template on a real
  database (create → preview → bogus action) and checks styles' starters
  point at installed types. Add your own tests for anything clever,
  especially TypeScript ↔ SQL mirrors.
