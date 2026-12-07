# Stage template

Copy with `npm run new:stage <type>` (lower-case letters, digits and `_`).
The script copies this folder to `src/stages/<type>/`, renames `skeleton`
to your type everywhere, and that's it — the registry finds it, and
`npm run db:bundle` (part of `npm run build`) picks up its `server.sql`.

| File         | What it is                                                         |
| ------------ | ------------------------------------------------------------------ |
| `index.ts`   | Metadata, templates and hooks (`defineStage`). Keep it light.      |
| `Player.tsx` | What players see. Gets `view` from `view_<type>`, calls `act`.     |
| `Editor.tsx` | The control-panel form for `public` and `secret` config.           |
| `server.sql` | `view_` / `act_` / `live_` / `meta_<type>` — answers checked here. |

Then: run the database setup again (Supabase SQL editor, or just restart
`npm run dev` locally), and run `npm test` — the plugin tests check your
new type against the contract and send it a bogus action on a real database.

Full guide: `docs/PLUGINS.md`.
