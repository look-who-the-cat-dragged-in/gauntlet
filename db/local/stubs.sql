-- Local-only stand-ins for the pieces of Supabase the schema relies on
-- (roles, auth.uid(), auth.jwt(), storage tables). Used by the test suite and
-- the `npm run dev` sandbox. Never run this against a real Supabase project.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;

create schema if not exists auth;
create table if not exists auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text unique not null,
  encrypted_password text not null,
  created_at         timestamptz not null default now()
);

create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;

grant usage on schema auth to anon, authenticated;
grant execute on all functions in schema auth to anon, authenticated;

create schema if not exists storage;
create table if not exists storage.buckets (
  id                 text primary key,
  name               text not null,
  public             boolean default false,
  file_size_limit    bigint,
  allowed_mime_types text[]
);
create table if not exists storage.objects (
  id         uuid primary key default gen_random_uuid(),
  bucket_id  text references storage.buckets (id),
  name       text,
  created_at timestamptz default now()
);
alter table storage.objects enable row level security;

-- Sandbox admin sign-in: the first email/password used becomes the account.
create or replace function public.local_auth_signin(p_email text, p_password text) returns jsonb
language plpgsql security definer as $$
declare u auth.users;
begin
  select * into u from auth.users where email = lower(btrim(p_email));
  if not found then
    if exists (select 1 from auth.users) then
      return jsonb_build_object('ok', false, 'error', 'Invalid login credentials');
    end if;
    insert into auth.users (email, encrypted_password)
    values (lower(btrim(p_email)), extensions.crypt(p_password, extensions.gen_salt('bf', 6)))
    returning * into u;
  elsif extensions.crypt(p_password, u.encrypted_password) <> u.encrypted_password then
    return jsonb_build_object('ok', false, 'error', 'Invalid login credentials');
  end if;
  return jsonb_build_object('ok', true, 'id', u.id, 'email', u.email);
end $$;
