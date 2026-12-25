-- Tests of the access rules and guest_guide(). Run with tests/db/run.sh (plain PostgreSQL 14+).
\set ON_ERROR_STOP on
\pset tuples_only on
\o /dev/null
insert into neon_auth."user" values ('user-a', 'a@x'), ('user-b', 'b@x'), ('user-c', 'c@x');

create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

-- host A creates a home with sections and two stays
set role authenticated; set request.jwt.claim.sub = 'user-a';
insert into public.homes (id, name, timezone, unlock_days) values ('10000000-0000-0000-0000-000000000001', 'Stugan', 'Europe/Stockholm', 1);
insert into public.sections (home_id, kind, title, body, items, position) values
  ('10000000-0000-0000-0000-000000000001', 'entry', 'Keys', '', '[{"label":"Box","value":"By the door"},{"label":"Code","value":"4821","secret":true},{"label":"Empty","value":"","secret":true}]', 1),
  ('10000000-0000-0000-0000-000000000001', 'tv', 'TV', '1. Power on', '[]', 0),
  ('10000000-0000-0000-0000-000000000001', 'laundry', 'Laundry', '  ', '[{"label":"x","value":""}]', 2);
insert into public.stays (id, home_id, guest_name, arrive, depart, code) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Now guest', current_date - 1, current_date + 2, 'AAAAAAAAAA'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Later guest', current_date + 10, current_date + 12, null);
select pg_temp.check((select count(*) from public.homes) = 1, 'host sees own home');
select pg_temp.check((select role from public.home_hosts) = 'owner', 'creator becomes owner');
select pg_temp.check((select code from public.stays where guest_name = 'Now guest') ~ '^[A-HJKMNP-Z2-9]{10}$', 'code is made by the database, not the app');
update public.stays set code = 'BBBBBBBBBB' where guest_name = 'Now guest';
select pg_temp.check((select code from public.stays where guest_name = 'Now guest') <> 'BBBBBBBBBB', 'code cannot be changed');
select pg_temp.check((select count(distinct code) from public.stays) = 2, 'codes differ');

-- host B sees nothing of A and cannot write into A's home
set request.jwt.claim.sub = 'user-b';
select pg_temp.check((select count(*) from public.homes) = 0 and (select count(*) from public.sections) = 0 and (select count(*) from public.stays) = 0, 'other host sees nothing');
do $$ begin
  begin insert into public.sections (home_id, title) values ('10000000-0000-0000-0000-000000000001', 'hack'); raise exception 'insert allowed';
  exception when insufficient_privilege then null; end;
  begin insert into public.homes (name, owner_id) values ('x', 'user-a'); raise exception 'insert allowed';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check(true, 'other host cannot add sections to, or homes for, someone else');
update public.homes set name = 'hacked'; delete from public.stays;
reset role;
select pg_temp.check((select name from public.homes) = 'Stugan' and (select count(*) from public.stays) = 2, 'other host cannot change or delete');

-- the Data API's anonymous role cannot read tables or call guest_guide (only the server function does)
set role anonymous; set request.jwt.claim.sub = '';
do $$ begin
  begin perform * from public.stays; raise exception 'select allowed'; exception when insufficient_privilege then null; end;
  begin perform * from public.homes; raise exception 'select allowed'; exception when insufficient_privilege then null; end;
end $$;
do $$ begin
  begin perform public.guest_guide('NOPENOPE22'); raise exception 'call allowed'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check(true, 'anonymous cannot read tables or call guest_guide');
reset role;
select pg_temp.check(public.guest_guide('NOPENOPE22') is null, 'unknown code gives nothing');
create temp table codes as select guest_name, code from public.stays;
grant select on codes to anonymous, authenticated;
select pg_temp.check((public.guest_guide((select code from codes where guest_name = 'Now guest')))->>'unlocked' = 'true', 'current stay is unlocked');
select pg_temp.check((public.guest_guide(lower(substr(c, 1, 5)) || '-' || substr(c, 6)))->'home'->>'name' = 'Stugan', 'code works in lower case with a dash')
  from (select code c from codes where guest_name = 'Now guest') x;
select pg_temp.check(jsonb_array_length(g->'sections') = 2 and g->'sections'->0->>'title' = 'TV', 'empty sections left out, in position order')
  from (select public.guest_guide(code) g from codes where guest_name = 'Now guest') x;
reset role;
update public.sections set media = '[{"path":"h/s/1.jpg","type":"image"}]' where title = 'TV';
select pg_temp.check(g->'sections'->0->'media'->0->>'type' = 'image' and g->'sections'->0->'media'->0->>'path' = 'h/s/1.jpg', 'photos and videos are in the guide under "media"')
  from (select public.guest_guide(code) g from codes where guest_name = 'Now guest') x;
select pg_temp.check(g->'sections'->1->'items'->1->>'value' = '4821' and jsonb_array_length(g->'sections'->1->'items') = 2, 'secret shown while unlocked, empty rows left out')
  from (select public.guest_guide(code) g from codes where guest_name = 'Now guest') x;
select pg_temp.check(g->>'unlocked' = 'false' and not (g->'sections'->1->'items'->1 ? 'value') and g->'sections'->1->'items'->1->>'locked' = 'true'
  and g->'sections'->1->'items'->0->>'value' = 'By the door', 'future stay: secret hidden, other rows shown')
  from (select public.guest_guide(code) g from codes where guest_name = 'Later guest') x;
select pg_temp.check((public.guest_guide(code))->>'unlock_from' = (current_date + 9)::text, 'unlock date is a day before arrival')
  from codes where guest_name = 'Later guest';

-- recommended places: a section with only a named place is shown; unknown fields and nameless places are left out
insert into public.sections (home_id, kind, title, places, position) values
  ('10000000-0000-0000-0000-000000000001', 'local', 'Tips', '[{"cat":"restaurant","name":" Krogen ","booking":"https://krogen.se","note":"","x":"y"},{"cat":"beach","name":" "},{"name":"Annat"}]', 5),
  ('10000000-0000-0000-0000-000000000001', 'local', 'Empty tips', '[{"cat":"beach","name":""}]', 6);
select pg_temp.check(jsonb_array_length(g->'sections') = 3 and g->'sections'->2->'places' = '[{"cat":"restaurant","name":"Krogen","booking":"https://krogen.se"},{"cat":"other","name":"Annat"}]'
  and g->'sections'->0->'places' = '[]', 'places are in the guide, cleaned')
  from (select public.guest_guide(code) g from codes where guest_name = 'Later guest') x;

-- expired stay: guide closed
insert into public.stays (home_id, guest_name, arrive, depart) values ('10000000-0000-0000-0000-000000000001', 'Old guest', current_date - 10, current_date - 2);
insert into codes select guest_name, code from public.stays where guest_name = 'Old guest';
select pg_temp.check((public.guest_guide(code))->>'expired' = 'true' and (public.guest_guide(code)) -> 'sections' is null, 'guide closed after the day after departure')
  from codes where guest_name = 'Old guest';

-- co-hosts: A invites C, C accepts and can edit; B (not invited) cannot accept a wrong token
set role authenticated; set request.jwt.claim.sub = 'user-a';
insert into public.host_invites (home_id, token) values ('10000000-0000-0000-0000-000000000001', 'x');
select pg_temp.check((select string_agg(email || ':' || role || ':' || is_me, ',') from public.list_hosts('10000000-0000-0000-0000-000000000001')) = 'a@x:owner:true', 'owner lists hosts');
reset role;
create temp table inv as select token from public.host_invites;
grant select on inv to authenticated, anonymous;
select pg_temp.check((select token from inv) ~ '^[A-HJKMNP-Z2-9]{20}$', 'invite token made by the database');
set role anonymous;
do $$ begin
  begin perform public.peek_host_invite('x'); raise exception 'call allowed'; exception when insufficient_privilege then null; end;
end $$;
set role authenticated; set request.jwt.claim.sub = 'user-c';
select pg_temp.check(public.peek_host_invite((select token from inv)) = 'Stugan', 'signed-in invitee can see the home name');
select pg_temp.check((select count(*) from public.homes) = 0, 'not yet a host');
select public.accept_host_invite(lower((select token from inv)));
select pg_temp.check((select count(*) from public.homes) = 1 and (select count(*) from public.stays) = 3, 'co-host sees the home and its stays');
update public.homes set name = 'Stugan vid sjön';
select pg_temp.check((select name from public.homes) = 'Stugan vid sjön', 'co-host can edit');
update public.homes set owner_id = 'user-c';
select pg_temp.check((select owner_id from public.homes) = 'user-a', 'co-host cannot take over ownership');
delete from public.homes;
select pg_temp.check((select count(*) from public.homes) = 1, 'co-host cannot delete the home');
delete from public.home_hosts where role = 'owner';
select pg_temp.check((select count(*) from public.home_hosts) = 2, 'co-host cannot remove the owner');
select pg_temp.check((select string_agg(email || ':' || role, ',') from public.list_hosts('10000000-0000-0000-0000-000000000001')) = 'a@x:owner,c@x:host', 'co-host sees both hosts with email');
select pg_temp.check((select count(*) from public.host_invites) = 0, 'invite used up');
set request.jwt.claim.sub = 'user-b';
do $$ begin
  begin perform public.accept_host_invite('AAAAAAAAAAAAAAAAAAAA'); raise exception 'accepted';
  exception when no_data_found then null; end;
end $$;
select pg_temp.check((select count(*) from public.homes) = 0, 'wrong invite gives nothing');

-- owner deletes their data: the home goes to the co-host
set request.jwt.claim.sub = 'user-a';
select public.delete_my_data();
reset role;
select pg_temp.check((select owner_id from public.homes) = 'user-c'
  and (select role from public.home_hosts where user_id = 'user-c') = 'owner', 'home passes to the co-host when the owner leaves');

-- last host deletes their data: everything goes
set role authenticated; set request.jwt.claim.sub = 'user-c';
select public.delete_my_data();
reset role;
select pg_temp.check((select count(*) from public.homes) + (select count(*) from public.sections) + (select count(*) from public.stays) + (select count(*) from public.home_hosts) = 0
  and (select count(*) from public.host_invites) = 0, 'last host deleting their data removes homes, sections, stays');
\o
\echo ALL DATABASE TESTS PASSED
