-- Repair installations where account plans were installed before the plan column.
alter table public.homes add column if not exists plan jsonb;
grant select (plan) on public.homes to authenticated;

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
returns void
language plpgsql security definer
set search_path = ''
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

revoke all on function public.create_home_with_plan(text, jsonb) from public, anon, authenticated;
revoke all on function public.save_initial_home_plan(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_home_with_plan(text, jsonb) to authenticated;
grant execute on function public.save_initial_home_plan(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
