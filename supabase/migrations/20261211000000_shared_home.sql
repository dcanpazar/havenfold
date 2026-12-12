-- No client may read memberships or invitations directly.
create table public.homes (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  owner_id uuid not null references auth.users(id) on delete cascade
);

create table public.home_members (
  home_id uuid not null references public.homes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (home_id, user_id)
);

create table public.home_invites (
  token_hash bytea primary key,
  home_id uuid not null references public.homes(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

create table public.furniture (
  id uuid primary key,
  home_id uuid not null references public.homes(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  source_url text,
  width double precision not null check (width > 0 and width < 'Infinity'::double precision),
  height double precision not null check (height > 0 and height < 'Infinity'::double precision),
  depth double precision not null check (depth > 0 and depth < 'Infinity'::double precision),
  x double precision not null check (x > '-Infinity'::double precision and x < 'Infinity'::double precision),
  z double precision not null check (z > '-Infinity'::double precision and z < 'Infinity'::double precision),
  rotation double precision not null check (rotation > '-Infinity'::double precision and rotation < 'Infinity'::double precision)
);

create index home_members_user_id_idx on public.home_members(user_id);
create index furniture_home_id_idx on public.furniture(home_id);

alter table public.homes enable row level security;
alter table public.home_members enable row level security;
alter table public.home_invites enable row level security;
alter table public.furniture enable row level security;

revoke all on public.homes, public.home_members, public.home_invites, public.furniture
  from public, anon, authenticated;
grant select (id, name) on public.homes to authenticated;
grant select, insert, update, delete on public.furniture to authenticated;

-- This helper only answers whether the current caller belongs to the home.
create function public.is_home_member(target_home_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.home_members m
    where m.home_id = target_home_id and m.user_id = auth.uid()
  );
$$;
revoke all on function public.is_home_member(uuid) from public, anon, authenticated;
grant execute on function public.is_home_member(uuid) to authenticated;

create policy homes_select_member on public.homes for select to authenticated
  using (public.is_home_member(id));
create policy furniture_select_member on public.furniture for select to authenticated
  using (public.is_home_member(home_id));
create policy furniture_insert_member on public.furniture for insert to authenticated
  with check (public.is_home_member(home_id));
create policy furniture_update_member on public.furniture for update to authenticated
  using (public.is_home_member(home_id)) with check (public.is_home_member(home_id));
create policy furniture_delete_member on public.furniture for delete to authenticated
  using (public.is_home_member(home_id));

create function public.create_home(home_name text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  created public.homes%rowtype;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  insert into public.homes (name, owner_id) values (home_name, caller)
    returning * into created;
  insert into public.home_members (home_id, user_id) values (created.id, caller);
  return pg_catalog.jsonb_build_object('id', created.id, 'name', created.name);
end;
$$;

create function public.create_home_invite(target_home_id uuid)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  token text;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.homes h
    where h.id = target_home_id and h.owner_id = caller
      and public.is_home_member(h.id)
  ) then
    raise exception 'Home not found or not owned by caller' using errcode = '42501';
  end if;
  -- Two cryptographically random v4 UUIDs yield a 244-bit bearer token.
  token := pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '')
        || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '');
  insert into public.home_invites (token_hash, home_id, expires_at)
    values (pg_catalog.sha256(pg_catalog.convert_to(token, 'UTF8')),
            target_home_id, pg_catalog.clock_timestamp() + interval '7 days');
  return token;
end;
$$;

create function public.join_home(invite_token text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  invitation public.home_invites%rowtype;
  joined public.homes%rowtype;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if invite_token is null or invite_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid or expired invitation' using errcode = '22023';
  end if;
  select * into invitation from public.home_invites i
    where i.token_hash = pg_catalog.sha256(pg_catalog.convert_to(invite_token, 'UTF8'))
    for update;
  if not found or invitation.used_at is not null or invitation.expires_at <= pg_catalog.clock_timestamp() then
    raise exception 'Invalid or expired invitation' using errcode = '22023';
  end if;
  insert into public.home_members (home_id, user_id) values (invitation.home_id, caller)
    on conflict (home_id, user_id) do nothing;
  update public.home_invites set used_at = pg_catalog.clock_timestamp()
    where token_hash = invitation.token_hash;
  select * into strict joined from public.homes where id = invitation.home_id;
  return pg_catalog.jsonb_build_object('id', joined.id, 'name', joined.name);
end;
$$;

revoke all on function public.create_home(text) from public, anon, authenticated;
revoke all on function public.create_home_invite(uuid) from public, anon, authenticated;
revoke all on function public.join_home(text) from public, anon, authenticated;
grant execute on function public.create_home(text) to authenticated;
grant execute on function public.create_home_invite(uuid) to authenticated;
grant execute on function public.join_home(text) to authenticated;
