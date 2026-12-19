-- Rent My Home: database tables and access rules for Supabase.
-- Run all of it in the SQL Editor. It can be run again safely.
--
-- Hosts sign in. A home has one or more hosts (home_hosts; the creator is the owner, others join by invite link),
-- guide sections (keys, Wi-Fi, TV, ... with text, rows, photos and videos) and stays (one per guest booking).
-- Each stay has a random guest code. Guests get a temporary anonymous login and call guest_guide(code), which returns
-- that one guide, with secret rows (door codes, passwords) only from `unlock_days` before arrival until the day of
-- departure, and nothing once the day after departure has passed. Guests can never read the tables directly.
-- Needs: Authentication → Anonymous sign-ins turned on (see docs/supabase-setup.md).

-- Everything lives in its own schema, `rentmyhome`, so it can share a Supabase project with other apps
-- (here: Embla Golf, which uses `public`) and be moved out later with pg_dump --schema=rentmyhome.
-- The schema must be listed under Settings → API → Exposed schemas (see docs/supabase-setup.md).
-- Logins (auth.users) are shared with the other apps in the project.
create schema if not exists rentmyhome;
grant usage on schema rentmyhome to anon, authenticated, service_role;

/* ---------- guest codes ---------- */
-- 10 characters from an alphabet without look-alikes (no 0/O, 1/I/L). Random bytes come from gen_random_uuid().
create or replace function rentmyhome.new_guest_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  b bytea := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex');
  s text := '';
begin
  -- skip the uuid version/variant bytes (6 and 8) so every byte used is random
  for i in 0..11 loop
    if i not in (6, 8) then s := s || substr(alphabet, 1 + get_byte(b, i) % 31, 1); end if;
  end loop;
  return s;
end $$;

/* ---------- tables ---------- */
create table if not exists rentmyhome.homes (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 120),
  address       text check (char_length(address) <= 300),
  welcome       text check (char_length(welcome) <= 4000),
  checkin_time  text check (char_length(checkin_time) <= 20),
  checkout_time text check (char_length(checkout_time) <= 20),
  host_name     text check (char_length(host_name) <= 120),
  host_phone    text check (char_length(host_phone) <= 40),
  lang          text not null default 'sv' check (lang in ('sv', 'en')),
  timezone      text not null default 'Europe/Stockholm',
  unlock_days   int  not null default 1 check (unlock_days between 0 and 14),
  created_at    timestamptz not null default now()
);
create index if not exists homes_owner on rentmyhome.homes (owner_id);

create table if not exists rentmyhome.sections (
  id        uuid primary key default gen_random_uuid(),
  home_id   uuid not null references rentmyhome.homes(id) on delete cascade,
  kind      text not null default 'custom' check (char_length(kind) <= 30),
  title     text not null check (char_length(title) between 1 and 120),
  body      text not null default '' check (char_length(body) <= 10000),
  -- rows like {"label": "Door code", "value": "4821", "secret": true}
  items     jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 50),
  -- photos and videos: [{"path": "<home>/<section>/<file>", "type": "image" | "video"}]
  media     jsonb not null default '[]' check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 10),
  position  int not null default 0
);
alter table rentmyhome.sections add column if not exists media jsonb not null default '[]' check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 10);
create index if not exists sections_home on rentmyhome.sections (home_id, position);

create table if not exists rentmyhome.stays (
  id          uuid primary key default gen_random_uuid(),
  home_id     uuid not null references rentmyhome.homes(id) on delete cascade,
  guest_name  text not null check (char_length(guest_name) between 1 and 120),
  arrive      date not null,
  depart      date not null,
  message     text check (char_length(message) <= 4000),
  code        text not null unique default rentmyhome.new_guest_code(),
  created_at  timestamptz not null default now(),
  check (depart >= arrive)
);
create index if not exists stays_home on rentmyhome.stays (home_id, arrive);

/* ---------- hosts: every home has one or more hosts; the one who made it is the owner ---------- */
create table if not exists rentmyhome.home_hosts (
  home_id   uuid not null references rentmyhome.homes(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  role      text not null default 'host' check (role in ('owner', 'host')),
  added_at  timestamptz not null default now(),
  primary key (home_id, user_id)
);
create index if not exists home_hosts_user on rentmyhome.home_hosts (user_id);

-- A link a host sends to someone to make them a host too. Valid for 7 days, used once.
create table if not exists rentmyhome.host_invites (
  token       text primary key default rentmyhome.new_guest_code() || rentmyhome.new_guest_code(),
  home_id     uuid not null references rentmyhome.homes(id) on delete cascade,
  created_by  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days'
);

-- Guests sign in with a temporary (anonymous) login; opening a guide records which stay that login belongs to.
-- It gives access to the home's photos and videos until the day after departure.
create table if not exists rentmyhome.stay_guests (
  stay_id     uuid not null references rentmyhome.stays(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  claimed_at  timestamptz not null default now(),
  primary key (stay_id, user_id)
);

/* ---------- helpers ---------- */
-- Anonymous (guest) logins can never be hosts.
create or replace function rentmyhome.is_guest_login() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;
create or replace function rentmyhome.is_host(h uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from rentmyhome.home_hosts where home_id = h and user_id = auth.uid())
$$;
create or replace function rentmyhome.is_owner(h uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from rentmyhome.home_hosts where home_id = h and user_id = auth.uid() and role = 'owner')
$$;
-- The day a guest's access to a stay ends: the day after departure.
create or replace function rentmyhome.guest_access_until(st rentmyhome.stays) returns date
language sql immutable set search_path = '' as $$ select st.depart + 1 $$;

/* ---------- access rules ---------- */
alter table rentmyhome.homes       enable row level security;
alter table rentmyhome.sections    enable row level security;
alter table rentmyhome.stays       enable row level security;
alter table rentmyhome.home_hosts  enable row level security;
alter table rentmyhome.host_invites enable row level security;
alter table rentmyhome.stay_guests enable row level security;

revoke all on rentmyhome.homes, rentmyhome.sections, rentmyhome.stays, rentmyhome.home_hosts, rentmyhome.host_invites, rentmyhome.stay_guests from anon;
grant select, insert, update, delete on rentmyhome.homes, rentmyhome.sections, rentmyhome.stays to authenticated;
grant select, delete on rentmyhome.home_hosts to authenticated;
grant select, insert, delete on rentmyhome.host_invites to authenticated;
revoke all on rentmyhome.stay_guests from authenticated;

-- The guest code is always made by the database and never changed afterwards.
create or replace function rentmyhome.stays_fix_code() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.code := rentmyhome.new_guest_code(); else new.code := old.code; end if;
  return new;
end $$;
drop trigger if exists stays_fix_code on rentmyhome.stays;
create trigger stays_fix_code before insert or update on rentmyhome.stays for each row execute function rentmyhome.stays_fix_code();

-- Whoever creates a home becomes its owner (first host).
create or replace function rentmyhome.homes_add_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into rentmyhome.home_hosts (home_id, user_id, role) values (new.id, new.owner_id, 'owner') on conflict do nothing;
  return new;
end $$;
drop trigger if exists homes_add_owner on rentmyhome.homes;
create trigger homes_add_owner after insert on rentmyhome.homes for each row execute function rentmyhome.homes_add_owner();

-- The owner column only changes through delete_my_data().
create or replace function rentmyhome.homes_keep_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.owner_id is distinct from old.owner_id and current_setting('rmh.transfer', true) is distinct from 'on' then new.owner_id := old.owner_id; end if;
  return new;
end $$;
drop trigger if exists homes_keep_owner on rentmyhome.homes;
create trigger homes_keep_owner before update on rentmyhome.homes for each row execute function rentmyhome.homes_keep_owner();

-- Invite tokens are always made by the database.
create or replace function rentmyhome.host_invites_fix_token() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.token := rentmyhome.new_guest_code() || rentmyhome.new_guest_code();
  new.expires_at := now() + interval '7 days';
  return new;
end $$;
drop trigger if exists host_invites_fix_token on rentmyhome.host_invites;
create trigger host_invites_fix_token before insert on rentmyhome.host_invites for each row execute function rentmyhome.host_invites_fix_token();

drop policy if exists "own homes" on rentmyhome.homes;
drop policy if exists "hosts read homes" on rentmyhome.homes;
drop policy if exists "hosts create homes" on rentmyhome.homes;
drop policy if exists "hosts change homes" on rentmyhome.homes;
drop policy if exists "owner deletes home" on rentmyhome.homes;
create policy "hosts read homes" on rentmyhome.homes for select to authenticated
  using (owner_id = (select auth.uid()) or rentmyhome.is_host(id));
create policy "hosts create homes" on rentmyhome.homes for insert to authenticated
  with check (owner_id = (select auth.uid()) and not rentmyhome.is_guest_login());
create policy "hosts change homes" on rentmyhome.homes for update to authenticated
  using (rentmyhome.is_host(id)) with check (rentmyhome.is_host(id));
create policy "owner deletes home" on rentmyhome.homes for delete to authenticated
  using (rentmyhome.is_owner(id));

drop policy if exists "sections of own homes" on rentmyhome.sections;
create policy "sections of own homes" on rentmyhome.sections for all to authenticated
  using (rentmyhome.is_host(home_id)) with check (rentmyhome.is_host(home_id));

drop policy if exists "stays of own homes" on rentmyhome.stays;
create policy "stays of own homes" on rentmyhome.stays for all to authenticated
  using (rentmyhome.is_host(home_id)) with check (rentmyhome.is_host(home_id));

-- Hosts see who else hosts their homes. The owner can remove other hosts; any host can leave.
drop policy if exists "hosts see hosts" on rentmyhome.home_hosts;
create policy "hosts see hosts" on rentmyhome.home_hosts for select to authenticated using (rentmyhome.is_host(home_id));
drop policy if exists "remove host" on rentmyhome.home_hosts;
create policy "remove host" on rentmyhome.home_hosts for delete to authenticated
  using (role <> 'owner' and (user_id = (select auth.uid()) or rentmyhome.is_owner(home_id)));

drop policy if exists "hosts manage invites" on rentmyhome.host_invites;
create policy "hosts manage invites" on rentmyhome.host_invites for all to authenticated
  using (rentmyhome.is_host(home_id)) with check (rentmyhome.is_host(home_id) and created_by = (select auth.uid()));

/* ---------- co-hosts ---------- */
-- The hosts of a home with their email addresses, for the host page.
create or replace function rentmyhome.list_hosts(p_home uuid)
returns table (user_id uuid, email text, role text, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select hh.user_id, u.email::text, hh.role, hh.user_id = auth.uid()
  from rentmyhome.home_hosts hh join auth.users u on u.id = hh.user_id
  where hh.home_id = p_home and rentmyhome.is_host(p_home)
  order by hh.role = 'owner' desc, hh.added_at
$$;
revoke all on function rentmyhome.list_hosts(uuid) from public;
grant execute on function rentmyhome.list_hosts(uuid) to authenticated;

-- Accept a host invite: the signed-in (not guest) user becomes a host of the home. Returns the home id.
create or replace function rentmyhome.accept_host_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare inv rentmyhome.host_invites;
begin
  if auth.uid() is null or rentmyhome.is_guest_login() then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into inv from rentmyhome.host_invites where token = upper(regexp_replace(coalesce(p_token, ''), '[^A-Za-z0-9]', '', 'g'));
  if not found or inv.expires_at < now() then raise exception 'invite not found or expired' using errcode = 'P0002'; end if;
  insert into rentmyhome.home_hosts (home_id, user_id, role) values (inv.home_id, auth.uid(), 'host') on conflict do nothing;
  delete from rentmyhome.host_invites where token = inv.token;
  return inv.home_id;
end $$;
revoke all on function rentmyhome.accept_host_invite(text) from public;
grant execute on function rentmyhome.accept_host_invite(text) to authenticated;

-- Name of the home an invite is for, so the invite page can say it before the person accepts.
create or replace function rentmyhome.peek_host_invite(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  select h.name from rentmyhome.host_invites i join rentmyhome.homes h on h.id = i.home_id
  where i.token = upper(regexp_replace(coalesce(p_token, ''), '[^A-Za-z0-9]', '', 'g')) and i.expires_at >= now()
$$;
revoke all on function rentmyhome.peek_host_invite(text) from public;
grant execute on function rentmyhome.peek_host_invite(text) to anon, authenticated;

/* ---------- the guide for one guest ---------- */
-- Same rules as buildGuide() in src/guide.js: empty sections and rows are left out, secret rows lose their value
-- unless today (in the home's time zone) is between arrive - unlock_days and depart.
-- From the day after departure + 1 the code no longer opens the guide: {"expired": true}.
-- When the guest is signed in (temporary anonymous login), the login is tied to the stay (stay_guests),
-- which lets it fetch the home's photos and videos.
create or replace function rentmyhome.guest_guide(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  st rentmyhome.stays; h rentmyhome.homes;
  today date; open boolean;
begin
  if char_length(c) <> 10 then return null; end if;
  select * into st from rentmyhome.stays where code = c;
  if not found then return null; end if;
  select * into h from rentmyhome.homes where id = st.home_id;
  today := (now() at time zone h.timezone)::date;
  if today > rentmyhome.guest_access_until(st) then
    return jsonb_build_object('expired', true, 'home', jsonb_build_object('name', h.name));
  end if;
  if auth.uid() is not null then
    insert into rentmyhome.stay_guests (stay_id, user_id) values (st.id, auth.uid()) on conflict do nothing;
  end if;
  open := today between st.arrive - h.unlock_days and st.depart;
  return jsonb_build_object(
    'home', jsonb_build_object('name', h.name, 'address', h.address, 'welcome', h.welcome,
      'checkin_time', h.checkin_time, 'checkout_time', h.checkout_time,
      'host_name', h.host_name, 'host_phone', h.host_phone, 'lang', h.lang),
    'stay', jsonb_build_object('guest_name', st.guest_name, 'arrive', st.arrive, 'depart', st.depart, 'message', coalesce(st.message, '')),
    'unlocked', open,
    'unlock_from', st.arrive - h.unlock_days,
    'access_until', rentmyhome.guest_access_until(st),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'body', s.body, 'rentmyhome-media', s.media,
        'items', coalesce((
          select jsonb_agg(case when coalesce((i->>'secret')::boolean, false) and not open
                                then jsonb_build_object('label', i->>'label', 'secret', true, 'locked', true)
                                else jsonb_build_object('label', i->>'label', 'value', i->>'value', 'secret', coalesce((i->>'secret')::boolean, false)) end
                           order by n)
          from jsonb_array_elements(s.items) with ordinality as x(i, n)
          where btrim(coalesce(i->>'value', '')) <> ''), '[]'::jsonb))
        order by s.position)
      from rentmyhome.sections s
      where s.home_id = h.id
        and (btrim(s.body) <> '' or jsonb_array_length(s.media) > 0
             or exists (select 1 from jsonb_array_elements(s.items) i where btrim(coalesce(i->>'value', '')) <> ''))
    ), '[]'::jsonb)
  );
end $$;
revoke all on function rentmyhome.guest_guide(text) from public;
grant execute on function rentmyhome.guest_guide(text) to anon, authenticated;

/* ---------- photos and videos (Supabase Storage, private bucket "rentmyhome-media") ---------- */
-- Files are stored as <home id>/<section id>/<file>. Hosts of the home can add, see and delete them;
-- a guest login tied to a stay of the home can see them until the day after departure.
create or replace function rentmyhome.can_see_media(object_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare first text := split_part(object_name, '/', 1); h uuid;
begin
  if first !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  h := first::uuid;
  return rentmyhome.is_host(h) or exists (
    select 1 from rentmyhome.stay_guests g join rentmyhome.stays st on st.id = g.stay_id join rentmyhome.homes ho on ho.id = st.home_id
    where g.user_id = auth.uid() and st.home_id = h and (now() at time zone ho.timezone)::date <= rentmyhome.guest_access_until(st));
end $$;
create or replace function rentmyhome.can_change_media(object_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare first text := split_part(object_name, '/', 1);
begin
  return first ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and rentmyhome.is_host(first::uuid);
end $$;
grant execute on function rentmyhome.can_see_media(text), rentmyhome.can_change_media(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rentmyhome-media', 'rentmyhome-media', false, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "rentmyhome media: hosts and guests read" on storage.objects;
create policy "rentmyhome media: hosts and guests read" on storage.objects for select to authenticated
  using (bucket_id = 'rentmyhome-media' and rentmyhome.can_see_media(name));
drop policy if exists "rentmyhome media: hosts add" on storage.objects;
create policy "rentmyhome media: hosts add" on storage.objects for insert to authenticated
  with check (bucket_id = 'rentmyhome-media' and rentmyhome.can_change_media(name));
drop policy if exists "rentmyhome media: hosts change" on storage.objects;
create policy "rentmyhome media: hosts change" on storage.objects for update to authenticated
  using (bucket_id = 'rentmyhome-media' and rentmyhome.can_change_media(name));
drop policy if exists "rentmyhome media: hosts delete" on storage.objects;
create policy "rentmyhome media: hosts delete" on storage.objects for delete to authenticated
  using (bucket_id = 'rentmyhome-media' and rentmyhome.can_change_media(name));

/* ---------- delete my data ---------- */
-- The login is shared with the other apps in the project, so it is not removed here; only this app's data is.
-- Homes the user owns go to the longest-serving other host; homes with no other host are deleted
-- (with their sections and stays). The app removes the deleted homes' files first and then signs out.
-- (If the login itself is deleted, e.g. from another app, everything here follows through the foreign keys.)
create or replace function rentmyhome.delete_my_data() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; heir uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  for r in select home_id from rentmyhome.home_hosts where user_id = auth.uid() and role = 'owner' loop
    select user_id into heir from rentmyhome.home_hosts where home_id = r.home_id and user_id <> auth.uid() order by added_at limit 1;
    if heir is null then
      delete from rentmyhome.homes where id = r.home_id;
    else
      perform set_config('rmh.transfer', 'on', true);
      update rentmyhome.homes set owner_id = heir where id = r.home_id;
      perform set_config('rmh.transfer', 'off', true);
      update rentmyhome.home_hosts set role = 'owner' where home_id = r.home_id and user_id = heir;
    end if;
  end loop;
  delete from rentmyhome.home_hosts where user_id = auth.uid();
  delete from rentmyhome.host_invites where created_by = auth.uid();
  delete from rentmyhome.stay_guests where user_id = auth.uid();
end $$;
revoke all on function rentmyhome.delete_my_data() from public;
grant execute on function rentmyhome.delete_my_data() to authenticated;
drop function if exists rentmyhome.delete_my_account();

revoke all on function rentmyhome.new_guest_code() from public, anon;
grant execute on function rentmyhome.new_guest_code() to authenticated;
