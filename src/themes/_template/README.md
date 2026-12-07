# Style template

Copy with `npm run new:theme <id>`. The script copies this folder to
`src/themes/<id>/` and renames `skeleton` to your id — the registry finds it.

| File                  | Hook                | What it does                                   |
| --------------------- | ------------------- | ---------------------------------------------- |
| `index.ts`            | `defineTheme`       | Metadata, default config, requirements         |
| `types.ts`            | —                   | Your config and placement shapes               |
| `starters.ts`         | `starters`          | Ready-made stage lists for a new puzzle        |
| `Board.tsx`           | `Board`             | Replaces the default card board                |
| `Banner.tsx`          | `Banner`            | Shown above an open challenge                  |
| `ConfigEditor.tsx`    | `ConfigEditor`      | The style's settings on the puzzle page        |
| `PlacementEditor.tsx` | `PlacementEditor`   | Where one stage sits, on the stage editor      |

Everything but `index.ts` is optional. Styles are presentation only: they
never see answers and need no SQL. Run `npm test` to check it against the
contract. Full guide: `docs/PLUGINS.md`.
