-- ---------------------------------------------------------------------------
-- 99 · Grants — runs last so it covers every function defined above.
-- ---------------------------------------------------------------------------

-- Internal schema: nobody but the owner.
revoke all on all tables in schema game from public;
revoke all on all functions in schema game from public;
alter default privileges in schema game revoke all on functions from public;

grant usage on schema public to anon, authenticated;

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig, p.proname as name
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (p.proname like 'admin\_%' or p.proname like 'player\_%' or p.proname in ('ping', 'is_game_admin'))
  loop
    execute format('revoke all on function %s from public', r.sig);
    execute format('revoke all on function %s from anon', r.sig);
    execute format('revoke all on function %s from authenticated', r.sig);
    if r.name like 'admin\_%' or r.name = 'is_game_admin' then
      execute format('grant execute on function %s to authenticated', r.sig);
    else
      execute format('grant execute on function %s to anon, authenticated', r.sig);
    end if;
  end loop;
end $$;

-- Long runner replays can take a moment; give the API a little headroom.
alter role anon set statement_timeout = '20s';
alter role authenticated set statement_timeout = '30s';

-- Ask PostgREST to pick up the new functions and settings immediately.
notify pgrst, 'reload schema';
notify pgrst, 'reload config';
