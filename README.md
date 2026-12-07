# The Gauntlet

A multi-stage puzzle gauntlet for teams, with a hidden game-master control panel. **Several puzzles at once** — one per team, each with its own challenges, style, finish screen and hidden prize. Puzzle types and styles are **plugins**: one folder each, discovered automatically ([docs/PLUGINS.md](docs/PLUGINS.md)). Each player signs in with their own key; teammates share one board of challenges, split them up, and see who's on what. The game master builds, reorders, toggles and previews stages, forecasts how long it'll take, watches every team live, sends (or pre-scripts) taunts and hints, and hides GPS coordinates on the finish screen.

- **Setup:** [docs/SETUP.md](docs/SETUP.md)
- **Running a game:** [docs/GAME_MASTER_GUIDE.md](docs/GAME_MASTER_GUIDE.md)
- **Writing puzzle types and styles:** [docs/PLUGINS.md](docs/PLUGINS.md)

## How it works

- **Frontend** — React + TypeScript + Vite, deployed to GitHub Pages by `.github/workflows/deploy.yml`.
- **Backend** — Supabase (Postgres). All tables live in a private `game` schema with no client access; clients only call `SECURITY DEFINER` functions (`player_*` with a session token, `admin_*` for the authenticated game master). Answers and future stages never leave the database.
- **Single source of truth** — `supabase/setup.sql` is generated from `db/` and each stage type's `server.sql` by `npm run db:bundle`. It is idempotent.
- **Puzzles** — `game.campaigns`. Every stage and every team belongs to exactly one puzzle; stage order, sections, counts, the finish screen and the finale are all per puzzle. Site-wide settings (`game.settings`) keep only the sign-in screen and defaults.
- **Plugins** — puzzle types (`src/stages/<type>/`) decide what a challenge is and check it on the server; styles (`src/themes/<id>/`) decide how a puzzle's board looks and only ever see titles and *placements*. Both are found by `import.meta.glob`; the core never names a plugin. Plugins import from `src/sdk`.
- **Teams** — progress lives per team (`game.team_progress`), with per-person stats alongside (`game.member_progress`). Stage types keep a simple `(stage, player)` signature; `game.progress_state` resolves the player's team for them.
- **Local sandbox** — `npm run dev` without Supabase variables runs the real SQL in PGlite (Postgres in WebAssembly) behind the Vite dev server. The test suite uses the same harness.

## Commands

| Command | |
| --- | --- |
| `npm run dev` | App + local sandbox on http://localhost:5173 (`/control` for the control panel) |
| `npm test` | Database, security, plugin-contract, puzzle and replay-parity tests |
| `npm run typecheck` | TypeScript |
| `npm run build` | Bundle SQL, typecheck, production build |
| `npm run db:bundle` | Regenerate `supabase/setup.sql` |
| `npm run new:stage <type>` | New puzzle type from `src/stages/_template` |
| `npm run new:theme <id>` | New style from `src/themes/_template` |

## Project layout

```
db/core/            schema, migrations, helpers, sessions, player & admin APIs (plugin-agnostic)
db/final/           storage bucket + grants (always last)
db/local/           stand-ins for Supabase auth/storage (tests & sandbox only)
src/sdk/            the plugin API: define.ts (for index.ts), index.ts (kit), map.ts, avatar.ts
src/stages/<type>/  one folder per puzzle type: index.ts, Player.tsx, Editor.tsx, server.sql
src/stages/_template  copied by `npm run new:stage`
src/stages/shared/  kit behind the SDK (editor fields, AnswerBox, play hooks)
src/themes/<id>/    one folder per style: index.ts, starters.ts, Board, Banner, editors
src/themes/_template  copied by `npm run new:theme`
src/themes/avatar/  the little-person kit (exported as src/sdk/avatar)
src/player/         the game
src/admin/          the control panel (separate chunk); puzzles.ts = puzzle ops, budget.ts = forecast
src/ui/             design system (and ui/map, the Leaflet wrapper)
src/lib/            framework-free helpers (format, geo, prng, keygen…)
dev/                PGlite harness + Vite sandbox plugin
scripts/            SQL bundler, plugin scaffold
tests/              Vitest suites (tests/plugins.test.ts checks every plugin)
```

## Adding a puzzle type or a style

```
npm run new:stage my_type     # or: npm run new:theme my_style
```

That copies a working template, renames it, and you're done registering —
the control panel finds it. Edit the files, run `npm test`, and re-run
`supabase/setup.sql` if you added SQL. The full contract (every hook, the SQL
helpers, the SDK) is in [docs/PLUGINS.md](docs/PLUGINS.md).

The host handles locking, timing, teams, solve bookkeeping, scripted messages and events — a type only decides what the player sees and whether an action solves it. A style only decides how things look.

## Built-in puzzle types

`answer` · `quiz` · `crossword` · `connections` · `wordwall` · `order` · `passcode` · `match` · `lineup` · `decisions` · `overunder` · `seatfinder` · `chess` · `runner` · `catch` · `espresso` · `rocks` · `circle` · `clicker` · `coinflip` · `sync` · `hotspot` · `geo` · `captcha` · `page` · `interstitial`. Descriptions are in the control panel under **Library → Puzzle types**. Skill games are re-checked on the server: runner and circle scores are recomputed from the raw input, and the timed games (`seatfinder`, `catch`) draw from a server-issued seed with TypeScript/SQL mirrors (`sim.ts` ↔ `game.seat_free`, `spawns.ts` ↔ `game.catch_spawn`) that `tests/familystages.test.ts` holds to exact parity.

Built-in styles: `classic` (the plain default and fallback), `island`, `escape`.
