-- Stand-ins for what Neon Auth and the Data API add to a Neon database, so the rules can be tested on plain PostgreSQL:
-- the roles `authenticated` and `anonymous`, auth.user_id() (the JWT's sub claim) and Neon Auth's user table.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anonymous') then create role anonymous nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
create or replace function auth.user_id() returns text language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '') $$;
grant usage on schema auth to anonymous, authenticated;
grant execute on function auth.user_id() to anonymous, authenticated;
create schema if not exists neon_auth;
create table if not exists neon_auth."user" (id text primary key, email text);
