-- Tests of the access rules and guest_guide(). Run with tests/db/run.sh (plain PostgreSQL 14+).
\set ON_ERROR_STOP on
\pset tuples_only on
\o /dev/null
insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'a@x'), ('00000000-0000-0000-0000-00000000000b', 'b@x'), ('00000000-0000-0000-0000-00000000000c', 'c@x'), ('00000000-0000-0000-0000-0000000000a0', null);

create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

-- host A creates a home with sections and two stays
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into rentmyhome.homes (id, name, timezone, unlock_days) values ('10000000-0000-0000-0000-000000000001', 'Stugan', 'Europe/Stockholm', 1);
insert into rentmyhome.sections (home_id, kind, title, body, items, position) values
  ('10000000-0000-0000-0000-000000000001', 'entry', 'Keys', '', '[{"label":"Box","value":"By the door"},{"label":"Code","value":"4821","secret":true},{"label":"Empty","value":"","secret":true}]', 1),
  ('10000000-0000-0000-0000-000000000001', 'tv', 'TV', '1. Power on', '[]', 0),
  ('10000000-0000-0000-0000-000000000001', 'laundry', 'Laundry', '  ', '[{"label":"x","value":""}]', 2);
insert into rentmyhome.stays (id, home_id, guest_name, arrive, depart, code) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Now guest', current_date - 1, current_date + 2, 'AAAAAAAAAA'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Later guest', current_date + 10, current_date + 12, null);
select pg_temp.check((select count(*) from rentmyhome.homes) = 1, 'host sees own home');
select pg_temp.check((select role from rentmyhome.home_hosts) = 'owner', 'creator becomes owner');
select pg_temp.check((select code from rentmyhome.stays where guest_name = 'Now guest') ~ '^[A-HJKMNP-Z2-9]{10}$', 'code is made by the database, not the app');
update rentmyhome.stays set code = 'BBBBBBBBBB' where guest_name = 'Now guest';
select pg_temp.check((select code from rentmyhome.stays where guest_name = 'Now guest') <> 'BBBBBBBBBB', 'code cannot be changed');
select pg_temp.check((select count(distinct code) from rentmyhome.stays) = 2, 'codes differ');

-- host B sees nothing of A and cannot write into A's home
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select pg_temp.check((select count(*) from rentmyhome.homes) = 0 and (select count(*) from rentmyhome.sections) = 0 and (select count(*) from rentmyhome.stays) = 0, 'other host sees nothing');
do $$ begin
  begin insert into rentmyhome.sections (home_id, title) values ('10000000-0000-0000-0000-000000000001', 'hack'); raise exception 'insert allowed';
  exception when insufficient_privilege then null; end;
  begin insert into rentmyhome.homes (name, owner_id) values ('x', '00000000-0000-0000-0000-00000000000a'); raise exception 'insert allowed';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check(true, 'other host cannot add sections to, or homes for, someone else');
update rentmyhome.homes set name = 'hacked'; delete from rentmyhome.stays;
reset role;
select pg_temp.check((select name from rentmyhome.homes) = 'Stugan' and (select count(*) from rentmyhome.stays) = 2, 'other host cannot change or delete');

-- guests (not signed in) cannot read tables, only call guest_guide
set role anon; set request.jwt.claim.sub = '';
do $$ begin
  begin perform * from rentmyhome.stays; raise exception 'select allowed'; exception when insufficient_privilege then null; end;
  begin perform * from rentmyhome.homes; raise exception 'select allowed'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check(true, 'guests cannot read tables');
select pg_temp.check(rentmyhome.guest_guide('NOPENOPE22') is null, 'unknown code gives nothing');
reset role;
create temp table codes as select guest_name, code from rentmyhome.stays;
grant select on codes to anon, authenticated;
set role anon;
select pg_temp.check((rentmyhome.guest_guide((select code from codes where guest_name = 'Now guest')))->>'unlocked' = 'true', 'current stay is unlocked');
select pg_temp.check((rentmyhome.guest_guide(lower(substr(c, 1, 5)) || '-' || substr(c, 6)))->'home'->>'name' = 'Stugan', 'code works in lower case with a dash')
  from (select code c from codes where guest_name = 'Now guest') x;
select pg_temp.check(jsonb_array_length(g->'sections') = 2 and g->'sections'->0->>'title' = 'TV', 'empty sections left out, in position order')
  from (select rentmyhome.guest_guide(code) g from codes where guest_name = 'Now guest') x;
select pg_temp.check(g->'sections'->1->'items'->1->>'value' = '4821' and jsonb_array_length(g->'sections'->1->'items') = 2, 'secret shown while unlocked, empty rows left out')
  from (select rentmyhome.guest_guide(code) g from codes where guest_name = 'Now guest') x;
select pg_temp.check(g->>'unlocked' = 'false' and not (g->'sections'->1->'items'->1 ? 'value') and g->'sections'->1->'items'->1->>'locked' = 'true'
  and g->'sections'->1->'items'->0->>'value' = 'By the door', 'future stay: secret hidden, other rows shown')
  from (select rentmyhome.guest_guide(code) g from codes where guest_name = 'Later guest') x;
select pg_temp.check((rentmyhome.guest_guide(code))->>'unlock_from' = (current_date + 9)::text, 'unlock date is a day before arrival')
  from codes where guest_name = 'Later guest';
reset role;

-- expired stay: guide closed
reset role;
insert into rentmyhome.stays (home_id, guest_name, arrive, depart) values ('10000000-0000-0000-0000-000000000001', 'Old guest', current_date - 10, current_date - 2);
insert into codes select guest_name, code from rentmyhome.stays where guest_name = 'Old guest';
set role anon;
select pg_temp.check((rentmyhome.guest_guide(code))->>'expired' = 'true' and (rentmyhome.guest_guide(code)) -> 'sections' is null, 'guide closed after the day after departure')
  from codes where guest_name = 'Old guest';
reset role;

-- guest temporary login: opening the guide ties the login to the stay and opens the media
insert into storage.objects (bucket_id, name) values ('rentmyhome-media', '10000000-0000-0000-0000-000000000001/s/tv.jpg'), ('rentmyhome-media', 'not-a-uuid/x.jpg');
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a0'; set request.jwt.claims = '{"is_anonymous": true}';
select pg_temp.check((select count(*) from storage.objects) = 0, 'guest login sees no media before opening a guide');
select pg_temp.check((select count(*) from rentmyhome.homes) = 0, 'guest login cannot read homes');
do $$ begin
  begin insert into rentmyhome.homes (name) values ('guest home'); raise exception 'insert allowed';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check(true, 'guest login cannot create homes');
select rentmyhome.guest_guide(code) from codes where guest_name = 'Old guest';
select pg_temp.check((select count(*) from storage.objects) = 0, 'expired stay gives no media');
select rentmyhome.guest_guide(code) from codes where guest_name = 'Now guest';
select pg_temp.check((select count(*) from storage.objects) = 1, 'guest login sees the home''s media after opening its guide');
do $$ begin
  begin insert into storage.objects (bucket_id, name) values ('rentmyhome-media', '10000000-0000-0000-0000-000000000001/s/x.jpg'); raise exception 'insert allowed';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check(true, 'guest login cannot upload');
set request.jwt.claims = '{}';
reset role;

-- co-hosts: A invites C, C accepts and can edit; B (not invited) cannot accept a wrong token
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into rentmyhome.host_invites (home_id, token) values ('10000000-0000-0000-0000-000000000001', 'x');
select pg_temp.check((select string_agg(email || ':' || role || ':' || is_me, ',') from rentmyhome.list_hosts('10000000-0000-0000-0000-000000000001')) = 'a@x:owner:true', 'owner lists hosts');
reset role;
create temp table inv as select token from rentmyhome.host_invites;
grant select on inv to authenticated, anon;
select pg_temp.check((select token from inv) ~ '^[A-HJKMNP-Z2-9]{20}$', 'invite token made by the database');
set role anon;
select pg_temp.check(rentmyhome.peek_host_invite((select token from inv)) = 'Stugan', 'invite page can show the home name');
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select pg_temp.check((select count(*) from rentmyhome.homes) = 0, 'not yet a host');
select rentmyhome.accept_host_invite(lower((select token from inv)));
select pg_temp.check((select count(*) from rentmyhome.homes) = 1 and (select count(*) from rentmyhome.stays) = 3, 'co-host sees the home and its stays');
update rentmyhome.homes set name = 'Stugan vid sjön';
select pg_temp.check((select name from rentmyhome.homes) = 'Stugan vid sjön', 'co-host can edit');
update rentmyhome.homes set owner_id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.check((select owner_id from rentmyhome.homes) = '00000000-0000-0000-0000-00000000000a', 'co-host cannot take over ownership');
delete from rentmyhome.homes;
select pg_temp.check((select count(*) from rentmyhome.homes) = 1, 'co-host cannot delete the home');
delete from rentmyhome.home_hosts where role = 'owner';
select pg_temp.check((select count(*) from rentmyhome.home_hosts) = 2, 'co-host cannot remove the owner');
select pg_temp.check((select count(*) from storage.objects) = 1, 'co-host sees media');
select pg_temp.check((select count(*) from rentmyhome.host_invites) = 0, 'invite used up');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  begin perform rentmyhome.accept_host_invite('AAAAAAAAAAAAAAAAAAAA'); raise exception 'accepted';
  exception when no_data_found then null; end;
end $$;
select pg_temp.check((select count(*) from rentmyhome.homes) = 0, 'wrong invite gives nothing');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a0'; set request.jwt.claims = '{"is_anonymous": true}';
do $$ begin
  begin perform rentmyhome.accept_host_invite('AAAAAAAAAAAAAAAAAAAA'); raise exception 'accepted';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check(true, 'guest login cannot accept host invites');
set request.jwt.claims = '{}';

-- owner deletes their data: the home goes to the co-host
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select rentmyhome.delete_my_data();
reset role;
select pg_temp.check((select owner_id from rentmyhome.homes) = '00000000-0000-0000-0000-00000000000c'
  and (select role from rentmyhome.home_hosts where user_id = '00000000-0000-0000-0000-00000000000c') = 'owner', 'home passes to the co-host when the owner leaves');

-- last host deletes their data: everything goes
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select rentmyhome.delete_my_data();
reset role;
select pg_temp.check((select count(*) from rentmyhome.homes) + (select count(*) from rentmyhome.sections) + (select count(*) from rentmyhome.stays) + (select count(*) from rentmyhome.home_hosts) = 0
  and (select count(*) from auth.users) = 4, 'last host deleting their data removes homes, sections, stays, keeps the shared login');
\o
\echo ALL DATABASE TESTS PASSED
