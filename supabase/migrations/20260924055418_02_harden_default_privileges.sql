-- Close two gaps in the ticket 01 defaults that every later ticket inherits.
--
-- 1. Function EXECUTE for PUBLIC is a global default in Postgres; the schema-scoped revoke in 01
--    could not remove it, so anon could execute every function in public. Revoke it globally for
--    functions postgres creates from now on, and on the functions that already exist. Command
--    functions keep working because each migration grants execute to authenticated explicitly.
alter default privileges for role postgres revoke execute on functions from public;
revoke execute on all functions in schema public from public, anon;

-- 2. authenticated kept TRUNCATE, REFERENCES, TRIGGER and MAINTAIN on public tables. TRUNCATE
--    ignores row level security, so any signed-in user could wipe a table (audit_log included).
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables from authenticated;
revoke truncate, references, trigger, maintain on all tables in schema public from authenticated;
