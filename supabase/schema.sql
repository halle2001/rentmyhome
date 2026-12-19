-- Rent My Home: database tables and access rules for Supabase.
-- Run all of it in the SQL Editor. It can be run again safely.
--
-- Hosts sign in and own homes. A home has guide sections (keys, Wi-Fi, TV, ...) and stays (one per guest booking).
-- Each stay has a random guest code. Guests do not sign in: the app calls guest_guide(code), which returns that one
-- guide, with secret rows (door codes, passwords) only from `unlock_days` before arrival until the day of departure.
-- Guests can never read the tables directly.

/* ---------- guest codes ---------- */
-- 10 characters from an alphabet without look-alikes (no 0/O, 1/I/L). Random bytes come from gen_random_uuid().
create or replace function public.new_guest_code() returns text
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
create table if not exists public.homes (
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
create index if not exists homes_owner on public.homes (owner_id);

create table if not exists public.sections (
  id        uuid primary key default gen_random_uuid(),
  home_id   uuid not null references public.homes(id) on delete cascade,
  kind      text not null default 'custom' check (char_length(kind) <= 30),
  title     text not null check (char_length(title) between 1 and 120),
  body      text not null default '' check (char_length(body) <= 10000),
  -- rows like {"label": "Door code", "value": "4821", "secret": true}
  items     jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 50),
  position  int not null default 0
);
create index if not exists sections_home on public.sections (home_id, position);

create table if not exists public.stays (
  id          uuid primary key default gen_random_uuid(),
  home_id     uuid not null references public.homes(id) on delete cascade,
  guest_name  text not null check (char_length(guest_name) between 1 and 120),
  arrive      date not null,
  depart      date not null,
  message     text check (char_length(message) <= 4000),
  code        text not null unique default public.new_guest_code(),
  created_at  timestamptz not null default now(),
  check (depart >= arrive)
);
create index if not exists stays_home on public.stays (home_id, arrive);

/* ---------- access rules: a host sees and changes only their own homes ---------- */
alter table public.homes    enable row level security;
alter table public.sections enable row level security;
alter table public.stays    enable row level security;

revoke all on public.homes, public.sections, public.stays from anon;
grant select, insert, update, delete on public.homes, public.sections, public.stays to authenticated;

-- The guest code is always made by the database and never changed afterwards.
create or replace function public.stays_fix_code() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.code := public.new_guest_code(); else new.code := old.code; end if;
  return new;
end $$;
drop trigger if exists stays_fix_code on public.stays;
create trigger stays_fix_code before insert or update on public.stays for each row execute function public.stays_fix_code();

drop policy if exists "own homes" on public.homes;
create policy "own homes" on public.homes for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy if exists "sections of own homes" on public.sections;
create policy "sections of own homes" on public.sections for all to authenticated
  using (exists (select 1 from public.homes h where h.id = home_id and h.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.homes h where h.id = home_id and h.owner_id = (select auth.uid())));

drop policy if exists "stays of own homes" on public.stays;
create policy "stays of own homes" on public.stays for all to authenticated
  using (exists (select 1 from public.homes h where h.id = home_id and h.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.homes h where h.id = home_id and h.owner_id = (select auth.uid())));

/* ---------- the guide for one guest ---------- */
-- Same rules as buildGuide() in src/guide.js: empty sections and rows are left out, secret rows lose their value
-- unless today (in the home's time zone) is between arrive - unlock_days and depart.
create or replace function public.guest_guide(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  st public.stays; h public.homes;
  today date; open boolean;
begin
  if char_length(c) <> 10 then return null; end if;
  select * into st from public.stays where code = c;
  if not found then return null; end if;
  select * into h from public.homes where id = st.home_id;
  today := (now() at time zone h.timezone)::date;
  open := today between st.arrive - h.unlock_days and st.depart;
  return jsonb_build_object(
    'home', jsonb_build_object('name', h.name, 'address', h.address, 'welcome', h.welcome,
      'checkin_time', h.checkin_time, 'checkout_time', h.checkout_time,
      'host_name', h.host_name, 'host_phone', h.host_phone, 'lang', h.lang),
    'stay', jsonb_build_object('guest_name', st.guest_name, 'arrive', st.arrive, 'depart', st.depart, 'message', coalesce(st.message, '')),
    'unlocked', open,
    'unlock_from', st.arrive - h.unlock_days,
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'body', s.body,
        'items', coalesce((
          select jsonb_agg(case when coalesce((i->>'secret')::boolean, false) and not open
                                then jsonb_build_object('label', i->>'label', 'secret', true, 'locked', true)
                                else jsonb_build_object('label', i->>'label', 'value', i->>'value', 'secret', coalesce((i->>'secret')::boolean, false)) end
                           order by n)
          from jsonb_array_elements(s.items) with ordinality as x(i, n)
          where btrim(coalesce(i->>'value', '')) <> ''), '[]'::jsonb))
        order by s.position)
      from public.sections s
      where s.home_id = h.id
        and (btrim(s.body) <> '' or exists (select 1 from jsonb_array_elements(s.items) i where btrim(coalesce(i->>'value', '')) <> ''))
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.guest_guide(text) from public;
grant execute on function public.guest_guide(text) to anon, authenticated;

/* ---------- delete account: the login and, through the foreign keys, all homes, sections and stays ---------- */
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

revoke all on function public.new_guest_code() from public, anon;
grant execute on function public.new_guest_code() to authenticated;
