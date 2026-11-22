# The Gauntlet

A multi-stage puzzle gauntlet with a hidden game-master control panel. Players sign in and work through stages one at a time; the game master builds, reorders, toggles and previews stages, watches progress live, and sends hints.

- **Setup:** [docs/SETUP.md](docs/SETUP.md)
- **Running a game:** [docs/GAME_MASTER_GUIDE.md](docs/GAME_MASTER_GUIDE.md)

## How it works

- **Frontend** — React + TypeScript + Vite, deployed to GitHub Pages by `.github/workflows/deploy.yml`.
- **Backend** — Supabase (Postgres). All tables live in a private `game` schema with no client access; clients only call `SECURITY DEFINER` functions (`player_*` with a session token, `admin_*` for the authenticated game master). Answers and future stages never leave the database.
- **Single source of truth** — `supabase/setup.sql` is generated from `db/` and each stage type's `server.sql` by `npm run db:bundle`. It is idempotent.
- **Local sandbox** — `npm run dev` without Supabase variables runs the real SQL in PGlite (Postgres in WebAssembly) behind the Vite dev server. The test suite uses the same harness.

## Commands

| Command | |
| --- | --- |
| `npm run dev` | App + local sandbox on http://localhost:5173 (`/control` for the control panel) |
| `npm test` | Database, security, puzzle and replay-parity tests |
| `npm run typecheck` | TypeScript |
| `npm run build` | Bundle SQL, typecheck, production build |
| `npm run db:bundle` | Regenerate `supabase/setup.sql` |

## Project layout

```
db/core/          schema, helpers, sessions, player & admin APIs
db/final/         storage bucket + grants (always last)
db/local/         stand-ins for Supabase auth/storage (tests & sandbox only)
src/stages/<type> one folder per puzzle type: index.ts, Player.tsx, Editor.tsx, server.sql
src/player/       the game
src/admin/        the control panel (separate chunk)
src/ui/           design system
dev/              PGlite harness + Vite sandbox plugin
tests/            Vitest suites
```

## Adding a puzzle type

1. Create `src/stages/<type>/` with:
   - `index.ts` — a `defineStage({...})` module: label, icon, templates, `summarize`, optional `issues` / `describeLive`, and lazy `Player` / `Editor`.
   - `Player.tsx` — receives the server's `view` and an `act(action, payload)` function; calls `complete()` when solved.
   - `Editor.tsx` — edits `{ public, secret }` config. Only `public` is ever shown to players (through your view function).
   - `server.sql` — `game.view_<type>(stage, player)`, `game.act_<type>(stage, player, action, payload)` returning `{ solved: bool, … }`, and optionally `game.live_<type>` for the control panel.
2. Add it to `src/stages/registry.ts`.
3. `npm run db:bundle`, add tests, and re-run `supabase/setup.sql` in Supabase.

The host handles locking, timing, solve bookkeeping and events — a type only decides what the player sees and whether an action solves it.
