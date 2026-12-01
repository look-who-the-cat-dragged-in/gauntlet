-- ---------------------------------------------------------------------------
-- 05 · In-place upgrade from v1 (one player = one progress track) to v2 teams.
-- Safe to run any number of times; each step only acts on rows that still
-- need it. Nothing is deleted: the old per-player progress table is kept,
-- renamed to game.progress_legacy, after its rows are copied across.
-- ---------------------------------------------------------------------------

do $$
declare
  r      record;
  v_team uuid;
begin
  -- 1 · Every player belongs to a team. Players that existed before teams were
  --     playtest logins (nobody real had an account yet), so each gets its own
  --     playtest team. Regroup them on the Teams page.
  for r in select * from game.players where team_id is null order by created_at loop
    insert into game.teams (name, is_test, is_preview, require_all, unlocked_at, completed_at)
    values (case when r.is_preview then 'Preview' else r.display_name end,
            not r.is_preview, r.is_preview, true, r.started_at, r.completed_at)
    returning id into v_team;
    update game.players set team_id = v_team where id = r.id;
  end loop;

  -- 2 · Per-player progress → shared team progress + per-member stats.
  if to_regclass('game.progress') is not null and exists (
       select 1 from information_schema.columns
       where table_schema = 'game' and table_name = 'progress' and column_name = 'player_id') then
    execute $m$
      insert into game.team_progress (team_id, stage_id, unlocked_at, first_opened_at, solved_at, solved_by,
                                      solved_by_player, active_seconds, attempts, state)
      select p.team_id, g.stage_id, g.first_seen_at, g.first_seen_at, g.solved_at, g.solved_by,
             case when g.solved_by = 'player' then g.player_id end, g.active_seconds, g.attempts, g.state
      from game.progress g join game.players p on p.id = g.player_id
      on conflict (team_id, stage_id) do nothing
    $m$;
    execute $m$
      insert into game.member_progress (player_id, stage_id, first_opened_at, active_seconds, attempts)
      select g.player_id, g.stage_id, g.first_seen_at, g.active_seconds, g.attempts
      from game.progress g
      on conflict (player_id, stage_id) do nothing
    $m$;
    alter table game.progress rename to progress_legacy;
  end if;

  -- 3 · Events remember which team they belong to.
  update game.events e set team_id = p.team_id
  from game.players p
  where e.player_id = p.id and e.team_id is null;
end $$;

alter table game.players alter column team_id set not null;

-- ---------------------------------------------------------------------------
-- v3 · Puzzles. The game that existed before becomes the first puzzle, with
-- the copy, finale and play mode it already had. Re-running is a no-op.
-- ---------------------------------------------------------------------------
do $$
declare v_c uuid;
begin
  if not exists (select 1 from game.campaigns) then
    insert into game.campaigns (name, title, tagline, play_mode, show_stage_numbers, show_stage_total, waiting_note,
                                complete_title, complete_body, complete_image, finale_lat, finale_lng, finale_label,
                                finale_note, finale_map_link, target_minutes, position)
    select coalesce(nullif(btrim(title), ''), 'Main puzzle'), title, tagline, play_mode, show_stage_numbers, show_stage_total,
           waiting_note, complete_title, complete_body, complete_image, finale_lat, finale_lng, finale_label,
           finale_note, finale_map_link, target_minutes, 0
    from game.settings where id = 1;
  end if;
  select id into v_c from game.campaigns order by position, created_at limit 1;
  update game.stages set campaign_id = v_c where campaign_id is null;
  update game.teams set campaign_id = v_c where campaign_id is null;
end $$;

alter table game.stages alter column campaign_id set not null;
alter table game.teams alter column campaign_id set not null;
