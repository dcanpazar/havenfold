-- Version 2 plans are drawn by the user; version 1 preserves existing homes.
create or replace function public.create_home_with_plan(home_name text, home_plan jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare caller uuid := auth.uid(); created public.homes%rowtype;
begin
  if caller is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if home_plan is null or pg_catalog.jsonb_typeof(home_plan) <> 'object'
     or home_plan->>'version' not in ('1','2') or home_plan->>'version' is null
     or pg_catalog.pg_column_size(home_plan) > 1000000 then
    raise exception 'Invalid apartment plan' using errcode = '22023';
  end if;
  insert into public.homes (name, owner_id, plan) values (home_name, caller, home_plan) returning * into created;
  insert into public.home_members (home_id, user_id) values (created.id, caller);
  return pg_catalog.jsonb_build_object('id', created.id, 'name', created.name);
end;
$$;

create or replace function public.save_initial_home_plan(target_home_id uuid, home_plan jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if home_plan is null or pg_catalog.jsonb_typeof(home_plan) <> 'object'
     or home_plan->>'version' not in ('1','2') or home_plan->>'version' is null
     or pg_catalog.pg_column_size(home_plan) > 1000000 then
    raise exception 'Invalid apartment plan' using errcode = '22023';
  end if;
  update public.homes set plan = home_plan where id = target_home_id and owner_id = auth.uid() and plan is null;
  if not found then raise exception 'Home not found, not owned by you, or already has a plan' using errcode = '42501'; end if;
end;
$$;

create table public.pending_plan_imports (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  plan jsonb not null,
  claimed_at timestamptz
);
alter table public.pending_plan_imports enable row level security;
revoke all on public.pending_plan_imports from public, anon, authenticated;

create function public.has_pending_plan()
returns boolean language sql stable security definer set search_path = ''
as $$ select auth.uid() is not null and exists (select 1 from public.pending_plan_imports where owner_id = auth.uid() and claimed_at is null); $$;

create function public.claim_pending_plan()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  pending public.pending_plan_imports%rowtype;
  created public.homes%rowtype;
begin
  if caller is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into pending from public.pending_plan_imports where owner_id = caller and claimed_at is null for update;
  if not found then raise exception 'No apartment import is available for this account' using errcode = '42501'; end if;
  insert into public.homes (name, owner_id, plan) values (pending.name, caller, pending.plan) returning * into created;
  insert into public.home_members (home_id, user_id) values (created.id, caller);
  update public.pending_plan_imports set claimed_at = pg_catalog.clock_timestamp() where owner_id = caller;
  return pg_catalog.jsonb_build_object('id', created.id, 'name', created.name);
end;
$$;

revoke all on function public.has_pending_plan() from public, anon, authenticated;
revoke all on function public.claim_pending_plan() from public, anon, authenticated;
grant execute on function public.has_pending_plan() to authenticated;
grant execute on function public.claim_pending_plan() to authenticated;
