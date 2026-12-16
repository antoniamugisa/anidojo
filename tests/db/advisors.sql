-- The checks behind Supabase's security and performance advisors that apply
-- to this schema, as plain read-only queries. Each row is one finding.
-- Usage: psql "$DATABASE_URL" -f tests/db/advisors.sql
set default_transaction_read_only = on;

-- security: rls_disabled_in_public
select 'rls_disabled_in_public' as lint, c.relname as object
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
union all
-- security: function_search_path_mutable
select 'function_search_path_mutable', p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f'
  and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
union all
-- security: security_definer_view
select 'security_definer_view', c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'v'
  and not coalesce(c.reloptions @> array['security_invoker=on'] or c.reloptions @> array['security_invoker=true'], false)
union all
-- security: policy_exists_rls_disabled
select 'policy_exists_rls_disabled', c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and not c.relrowsecurity and exists (select 1 from pg_policy p where p.polrelid = c.oid)
union all
-- security: auth_users_exposed (a public view that selects from auth.users)
select 'auth_users_exposed', v.viewname
from pg_views v where v.schemaname = 'public' and v.definition ilike '%auth.users%'
union all
-- performance: auth_rls_initplan (auth.uid() not wrapped in a select)
select 'auth_rls_initplan', tablename || '.' || policyname
from pg_policies
where schemaname = 'public'
  and (coalesce(qual, '') || coalesce(with_check, '')) ~ 'auth\.uid\(\)'
  and (coalesce(qual, '') || coalesce(with_check, '')) !~* 'select auth\.uid\(\)'
union all
-- performance: multiple_permissive_policies (same table, role and action; FOR ALL counts for every action)
select 'multiple_permissive_policies', tablename || ' ' || action || ' ' || role
from pg_policies p
cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) action
cross join unnest(array['anon', 'authenticated']) role
where schemaname = 'public' and permissive = 'PERMISSIVE'
  and (cmd = action or cmd = 'ALL')
  and (role = any(roles) or 'public' = any(roles))
group by tablename, action, role
having count(*) > 1
union all
-- performance: unindexed_foreign_keys
select 'unindexed_foreign_keys', conrelid::regclass || '(' || a.attname || ')'
from pg_constraint c
join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
where c.contype = 'f' and connamespace = 'public'::regnamespace
  and not exists (
    select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]
  )
order by 1, 2;
