-- Tests of the access rules and guest_guide(). Run with tests/db/run.sh (plain PostgreSQL 14+).
\set ON_ERROR_STOP on
\pset tuples_only on
\o /dev/null
insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'a@x'), ('00000000-0000-0000-0000-00000000000b', 'b@x');

create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

-- host A creates a home with sections and two stays
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.homes (id, name, timezone, unlock_days) values ('10000000-0000-0000-0000-000000000001', 'Stugan', 'Europe/Stockholm', 1);
insert into public.sections (home_id, kind, title, body, items, position) values
  ('10000000-0000-0000-0000-000000000001', 'entry', 'Keys', '', '[{"label":"Box","value":"By the door"},{"label":"Code","value":"4821","secret":true},{"label":"Empty","value":"","secret":true}]', 1),
  ('10000000-0000-0000-0000-000000000001', 'tv', 'TV', '1. Power on', '[]', 0),
  ('10000000-0000-0000-0000-000000000001', 'laundry', 'Laundry', '  ', '[{"label":"x","value":""}]', 2);
insert into public.stays (id, home_id, guest_name, arrive, depart, code) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Now guest', current_date - 1, current_date + 2, 'AAAAAAAAAA'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Later guest', current_date + 10, current_date + 12, null);
select pg_temp.check((select count(*) from public.homes) = 1, 'host sees own home');
select pg_temp.check((select code from public.stays where guest_name = 'Now guest') ~ '^[A-HJKMNP-Z2-9]{10}$', 'code is made by the database, not the app');
update public.stays set code = 'BBBBBBBBBB' where guest_name = 'Now guest';
select pg_temp.check((select code from public.stays where guest_name = 'Now guest') <> 'BBBBBBBBBB', 'code cannot be changed');
select pg_temp.check((select count(distinct code) from public.stays) = 2, 'codes differ');

-- host B sees nothing of A and cannot write into A's home
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select pg_temp.check((select count(*) from public.homes) = 0 and (select count(*) from public.sections) = 0 and (select count(*) from public.stays) = 0, 'other host sees nothing');
do $$ begin
  begin insert into public.sections (home_id, title) values ('10000000-0000-0000-0000-000000000001', 'hack'); raise exception 'insert allowed';
  exception when insufficient_privilege then null; end;
  begin insert into public.homes (name, owner_id) values ('x', '00000000-0000-0000-0000-00000000000a'); raise exception 'insert allowed';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check(true, 'other host cannot add sections to, or homes for, someone else');
update public.homes set name = 'hacked'; delete from public.stays;
reset role;
select pg_temp.check((select name from public.homes) = 'Stugan' and (select count(*) from public.stays) = 2, 'other host cannot change or delete');

-- guests (not signed in) cannot read tables, only call guest_guide
set role anon; set request.jwt.claim.sub = '';
do $$ begin
  begin perform * from public.stays; raise exception 'select allowed'; exception when insufficient_privilege then null; end;
  begin perform * from public.homes; raise exception 'select allowed'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check(true, 'guests cannot read tables');
select pg_temp.check(public.guest_guide('NOPENOPE22') is null, 'unknown code gives nothing');
reset role;
create temp table codes as select guest_name, code from public.stays;
grant select on codes to anon;
set role anon;
select pg_temp.check((public.guest_guide((select code from codes where guest_name = 'Now guest')))->>'unlocked' = 'true', 'current stay is unlocked');
select pg_temp.check((public.guest_guide(lower(substr(c, 1, 5)) || '-' || substr(c, 6)))->'home'->>'name' = 'Stugan', 'code works in lower case with a dash')
  from (select code c from codes where guest_name = 'Now guest') x;
select pg_temp.check(jsonb_array_length(g->'sections') = 2 and g->'sections'->0->>'title' = 'TV', 'empty sections left out, in position order')
  from (select public.guest_guide(code) g from codes where guest_name = 'Now guest') x;
select pg_temp.check(g->'sections'->1->'items'->1->>'value' = '4821' and jsonb_array_length(g->'sections'->1->'items') = 2, 'secret shown while unlocked, empty rows left out')
  from (select public.guest_guide(code) g from codes where guest_name = 'Now guest') x;
select pg_temp.check(g->>'unlocked' = 'false' and not (g->'sections'->1->'items'->1 ? 'value') and g->'sections'->1->'items'->1->>'locked' = 'true'
  and g->'sections'->1->'items'->0->>'value' = 'By the door', 'future stay: secret hidden, other rows shown')
  from (select public.guest_guide(code) g from codes where guest_name = 'Later guest') x;
select pg_temp.check((public.guest_guide(code))->>'unlock_from' = (current_date + 9)::text, 'unlock date is a day before arrival')
  from codes where guest_name = 'Later guest';
reset role;

-- deleting the account removes everything of that host
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.delete_my_account();
reset role;
select pg_temp.check((select count(*) from public.homes) + (select count(*) from public.sections) + (select count(*) from public.stays) = 0
  and (select count(*) from auth.users) = 1, 'delete account removes login, homes, sections and stays only');
\o
\echo ALL DATABASE TESTS PASSED
