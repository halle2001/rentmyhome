-- Recommended places in a guide section (restaurants, beaches, shops ...): new column sections.places, passed on by guest_guide().
-- Run BEFORE deploying the app version that saves places. Only adds; can be run again safely. Same text as in db/schema.sql.
begin;
alter table public.sections add column if not exists places jsonb not null default '[]' check (jsonb_typeof(places) = 'array' and jsonb_array_length(places) <= 60);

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
  if today > public.guest_access_until(st) then
    return jsonb_build_object('expired', true, 'home', jsonb_build_object('name', h.name));
  end if;
  open := today between st.arrive - h.unlock_days and st.depart;
  return jsonb_build_object(
    'home', jsonb_build_object('name', h.name, 'address', h.address, 'welcome', h.welcome,
      'checkin_time', h.checkin_time, 'checkout_time', h.checkout_time,
      'host_name', h.host_name, 'host_phone', h.host_phone, 'lang', h.lang),
    'stay', jsonb_build_object('guest_name', st.guest_name, 'arrive', st.arrive, 'depart', st.depart, 'message', coalesce(st.message, '')),
    'unlocked', open,
    'unlock_from', st.arrive - h.unlock_days,
    'access_until', public.guest_access_until(st),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'body', s.body, 'media', s.media,
        'places', coalesce((
          select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
              'cat', coalesce(nullif(btrim(p->>'cat'), ''), 'other'), 'name', btrim(p->>'name'),
              'note', nullif(btrim(p->>'note'), ''), 'distance', nullif(btrim(p->>'distance'), ''),
              'address', nullif(btrim(p->>'address'), ''), 'hours', nullif(btrim(p->>'hours'), ''),
              'phone', nullif(btrim(p->>'phone'), ''), 'web', nullif(btrim(p->>'web'), ''),
              'booking', nullif(btrim(p->>'booking'), ''))) order by n)
          from jsonb_array_elements(s.places) with ordinality as y(p, n)
          where btrim(coalesce(p->>'name', '')) <> ''), '[]'::jsonb),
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
        and (btrim(s.body) <> '' or jsonb_array_length(s.media) > 0
             or exists (select 1 from jsonb_array_elements(s.items) i where btrim(coalesce(i->>'value', '')) <> '')
             or exists (select 1 from jsonb_array_elements(s.places) p where btrim(coalesce(p->>'name', '')) <> ''))
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.guest_guide(text) from public;
commit;

-- let the Data API see the new column
notify pgrst, 'reload schema';
