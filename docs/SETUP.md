# Setup

About 20 minutes, start to finish. You need a free **Supabase** account (the database) and a free **GitHub** account (the hosting). No servers to run, nothing to pay for.

```
Players' browser ──► GitHub Pages (the website: just HTML/JS, public)
                 └─► Supabase (database: answers, progress, photos — private)
```

The website itself contains no secrets. Every answer, code, photo, stage and bit of progress lives in Supabase, behind functions that only ever hand a player their *current* stage — never its answer, and never anything after it.

---

## 1 · Create the database (Supabase)

1. Go to **supabase.com**, sign up, and click **New project**.
   - Name: anything neutral (e.g. `gauntlet`). Region: closest to you. Plan: **Free**.
   - Save the database password somewhere safe (you won't need it day to day).
2. Wait a minute or two for the project to finish setting up.
3. Open **SQL Editor** (left sidebar) → **New query**.
4. Open [`supabase/setup.sql`](../supabase/setup.sql) from this project, copy **the whole file**, paste it in, and click **Run**.
   You should see *Success. No rows returned.* It's safe to run again any time.
5. Create your game-master login: **Authentication → Users → Add user → Create new user**.
   Enter your email and a strong password, tick **Auto Confirm User**, and create it.
6. Recommended — stop anyone else creating accounts: **Authentication → Sign In / Providers** (sometimes under *Settings*), and turn **off** “Allow new users to sign up”. (Even if you skip this, only the first account to open the control panel can ever be the game master.)
7. Find your connection details: click **Connect** at the top of the project (or **Project Settings → API Keys / Data API**) and copy:
   - the **Project URL** — looks like `https://abcdefgh.supabase.co`
   - the **publishable key** (newer projects, starts `sb_publishable_…`) or the **anon public** key (older projects, a long `eyJ…` string).
   Both are designed to be public — all protection is inside the database. **Never** use the `service_role` / secret key here.

---

## 2 · Publish the site (GitHub Pages)

1. On GitHub, create a **new repository**.
   - Pick a neutral name (e.g. `gauntlet`) — it becomes part of the web address.
   - Make it **Public** (free GitHub Pages requires it — see *What's public* below).
   - Don't add a README, .gitignore or license.
2. Upload the project. Easiest is the terminal, from this project folder:

   ```bash
   git add -A
   ```

   ```bash
   git commit -m "Initial commit"
   ```

   ```bash
   git branch -M main
   ```

   ```bash
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
   ```

   ```bash
   git push -u origin main
   ```

   No terminal? Use **GitHub Desktop**: *File → Add local repository* → pick the unzipped folder → *Publish repository* → untick “Keep this code private”.
   (GitHub's drag-and-drop uploader only takes 100 files at a time, so it's not a good fit here.)
3. In the repo: **Settings → Secrets and variables → Actions → Variables tab → New repository variable**. Add:

   | Name | Value |
   | --- | --- |
   | `SUPABASE_URL` | your Project URL |
   | `SUPABASE_ANON_KEY` | your publishable / anon key |
   | `ADMIN_PATH` | *(optional)* the control-panel address, e.g. `gm-otter-4421`. Defaults to `control`. |

4. **Settings → Pages → Build and deployment → Source:** choose **GitHub Actions**.
5. **Actions** tab → **Deploy to GitHub Pages** → **Run workflow**. Wait for the green tick (about two minutes; it runs the full test suite first).
6. Your site is live at:
   - Game: `https://YOUR-USERNAME.github.io/YOUR-REPO/`
   - Control panel: `https://YOUR-USERNAME.github.io/YOUR-REPO/control` (or your `ADMIN_PATH`)

   Open the control panel and sign in with the user from step 1.5. The first sign-in claims the game-master seat for good.

Every push to `main` redeploys automatically. Changing a variable needs a re-run of the workflow.

---

## 3 · First run

1. **Settings** — the game's title, tagline, the note under the sign-in form, and the finish screen.
2. **Teams → New team** — one for the real players, and a **playtest** team for trial runs.
3. **New player** — a username and a key for each person, on their team. Keys ignore capitals, spaces and dashes.
4. **Stages → Add stage** — pick a type, configure it, hit **Preview** to play it exactly as a player would, then switch it **Live**. Drag to reorder. Check the **Time budget** at the top.
5. **Settings → The finale** — drop the pin where the prize is.

See [GAME_MASTER_GUIDE.md](GAME_MASTER_GUIDE.md) (or **Guide** inside the control panel) for everything else.

---

## Updating later

When new puzzle types or fixes are added to the code:

1. Run `npm install` if `package.json` changed (the teams update added `leaflet`, for the map stages).
2. Replace/commit the changed files and push (the site redeploys itself).
3. Run the new `supabase/setup.sql` in the Supabase SQL Editor again. It only adds and replaces things and never deletes data.

**Escape room update (v4.2):** nothing to run in Supabase — this is all site code, and placements you've already made keep working exactly as before. On each escape-room stage, **Where it sits** now shows the whole room: every other object on that floor (drafts see-through, with a switch to hide them), numbered to match an **Also in this room** list where you can hover to find one or **Open** it. Click or drag to move this one, or use the arrow keys. A **Before / After** switch shows the room as players walk in and once everything's solved, and a new **When it's solved** choice decides what happens to the object: **Leave in plain sight** (the old behaviour, and the default), **Open** (the safe swings open, the chest lid lifts…) or **Remove** (it's taken away, leaving a trace). You'll get a heads-up if two objects share a spot or one hides another.

**December fixes (v4.1):** run the new `setup.sql` once (it only replaces one over/under function so players can see the full ingredient list after a guess — nothing is deleted, no progress is touched). Then open your **Over / under** stage in the control panel: a yellow box offers **Update starter foods…** — click it, check the summary, and **Save**. Your own foods, pictures and everyone's progress are kept. Nothing else needs doing: the Manager, rock-truck and Connections fixes are all in the site code.

**Upgrading to plugins (v4):** run the new `setup.sql` once. It adds the **archive** flag to puzzles and a hook for puzzle types' control-panel facts; nothing is renamed or removed. Puzzles in a style that needs certain settings (the island always shows the stage total) are fixed automatically the first time you open the control panel. New puzzle types and styles now go in their own folder — see [PLUGINS.md](PLUGINS.md).

**Upgrading to several puzzles (v3):** run the new `setup.sql` once. Everything you already had becomes your first puzzle — same stages, teams, finish screen and finale — so nothing changes for anyone mid-game. The storage bucket now also accepts PDFs (for the rulebook quiz) up to 50 MB. Then use **Puzzles → New puzzle** for the others.

**Upgrading from the version before teams:** the same `setup.sql` migrates you. Every existing player is put on their own **playtest** team with their progress intact (the old table is kept as `game.progress_legacy`). Then create the real team and its players.

---

## Trying it locally (optional)

With Node.js 20+ installed:

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173 for the game and http://localhost:5173/control for the control panel. With no Supabase variables set, the dev server runs a **local sandbox**: the real database code inside your computer, no setup needed. The first email/password you use in the sandbox becomes its game master. Sandbox data lives in `.local/` — delete that folder to start fresh.

`npm test` runs the full test suite (security, every puzzle type, and replay checks for the runner).

---

## What's public (and why that's fine)

Free GitHub Pages means a **public repository**. Anyone who finds it can read the code — including the control panel's code and address. That's OK by design:

- No answers, codes, photos, stage content, stage order or prize location are ever in the code. They live only in Supabase.
- The control panel is useless without your Supabase login.
- Players can only ever fetch the stages their team can see right now (and the finale only once they've finished), and every guess is checked (and rate-limited) on the server.

What someone *could* learn from the code is which **kinds** of puzzle exist. To keep even that hidden: never put real answers or hints in code or commit messages, give the repo a neutral name, and — if you want — host it from a separate GitHub account (the web address shows your username). A paid GitHub plan also allows Pages from a private repo.

Honest limits of anti-cheat: a sufficiently determined person could photograph the word wall and run text recognition on it, or spend real effort writing a bot for the runner or button stages. Everything easier than that — reading answers from the page, skipping stages, faking scores, scripting clicks, replaying requests, brute-forcing answers — is blocked.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Site says **“Almost ready”** | The `SUPABASE_URL` / `SUPABASE_ANON_KEY` variables are missing or misspelled. Fix them, then re-run the workflow. |
| Control panel says **database functions are missing** | Run `supabase/setup.sql` in the SQL Editor. |
| **“Not the game master”** | A different account claimed the seat. In the SQL Editor run `delete from game.admins;`, then sign in again with the right account. |
| Can't sign in to the control panel | Check the user exists under Authentication → Users and is confirmed. |
| Site stopped working after a quiet week | Supabase paused the free project. Click **Restore** in the Supabase dashboard. (The *Keep the database awake* workflow pings it every two days to prevent this.) |
| Photos won't upload | Make sure `setup.sql` ran completely — it creates the `stage-media` storage bucket. |
| Workflow fails at **Test** | Something in the code is broken; the site isn't redeployed until tests pass. Open the run's log for details. |
