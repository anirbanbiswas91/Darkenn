-- Read-only. Compare the installed game objects before applying the V3 migrations.
-- No player records, login details or puzzle contents are read.
with objects as (
  select c.oid, n.nspname || '.' || c.relname as name, c.relkind, c.relrowsecurity, c.reloptions
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where (n.nspname = 'public' and c.relname in ('players', 'daily_attempts', 'daily_scores', 'daily_leaderboard'))
     or (n.nspname = 'private' and c.relname = 'daily_score_audit')
), facts(section, item) as (
  select 'objects', concat_ws('|', name, relkind, relrowsecurity, reloptions,
    case when relkind = 'v' then pg_get_viewdef(oid, false) end)
  from objects
  union all
  select 'columns', concat_ws('|', o.name, a.attnum, a.attname, format_type(a.atttypid, a.atttypmod),
    a.attnotnull, a.attidentity, a.attgenerated, pg_get_expr(ad.adbin, ad.adrelid))
  from objects o join pg_attribute a on a.attrelid = o.oid
  left join pg_attrdef ad on ad.adrelid = a.attrelid and ad.adnum = a.attnum
  where a.attnum > 0 and not a.attisdropped
  union all
  select 'constraints', concat_ws('|', o.name, c.conname, c.convalidated, pg_get_constraintdef(c.oid))
  from objects o join pg_constraint c on c.conrelid = o.oid
  union all
  select 'indexes', concat_ws('|', o.name, i.indisvalid, pg_get_indexdef(i.indexrelid))
  from objects o join pg_index i on i.indrelid = o.oid
  union all
  select 'policies', concat_ws('|', schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check)
  from pg_policies where schemaname || '.' || tablename in (select name from objects)
  union all
  select 'triggers', concat_ws('|', o.name, t.tgenabled, pg_get_triggerdef(t.oid))
  from objects o join pg_trigger t on t.tgrelid = o.oid where not t.tgisinternal
  union all
  select 'grants', concat_ws('|', o.name, r.role_name, p.privilege)
  from objects o cross join unnest(array['anon','authenticated','service_role']) r(role_name)
  cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p(privilege)
  where has_table_privilege(r.role_name, o.oid, p.privilege)
  union all
  select 'column grants', concat_ws('|', o.name, a.attname, r.role_name, p.privilege)
  from objects o join pg_attribute a on a.attrelid = o.oid
  cross join unnest(array['anon','authenticated','service_role']) r(role_name)
  cross join unnest(array['SELECT','INSERT','UPDATE','REFERENCES']) p(privilege)
  where a.attnum > 0 and not a.attisdropped and has_column_privilege(r.role_name, o.oid, a.attnum, p.privilege)
    and not has_table_privilege(r.role_name, o.oid, p.privilege)
  union all
  select 'audit helper', concat_ws('|', pg_get_function_identity_arguments(f.oid), f.prosecdef, f.proconfig,
    replace(f.prosrc, chr(13), ''), has_function_privilege('anon',f.oid,'execute'),
    has_function_privilege('authenticated',f.oid,'execute'), has_function_privilege('service_role',f.oid,'execute'))
  from pg_proc f where f.pronamespace = 'public'::regnamespace and f.proname = 'write_daily_score_audit'
)
select section, count(*)::int as items,
  encode(sha256(convert_to(string_agg(item, chr(10) order by item collate "C"), 'UTF8')), 'hex') as fingerprint
from facts group by section order by section collate "C";
