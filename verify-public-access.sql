-- Run in the Supabase SQL editor after security-hardening.sql.
-- This transaction only reads privilege/policy-filtered data and rolls back.
begin;
set local role anon;

select
  count(*) as hidden_or_inactive_events_visible_to_anon
from public.events
where visibility is distinct from 'visible'
   or is_active is distinct from true;

select
  count(*) as hidden_or_inactive_events_exposed_by_season_view
from public.season_event_summary v
left join public.events e on e.id = v.id
where e.id is null
   or e.visibility is distinct from 'visible'
   or e.is_active is distinct from true;

select
  count(*) as hidden_or_inactive_events_exposed_by_detail_view
from public.store_detail_summary v
left join public.events e on e.id = v.id
where e.id is null
   or e.visibility is distinct from 'visible'
   or e.is_active is distinct from true;

select
  count(*) as inactive_venues_visible_to_anon
from public.venues
where is_active is distinct from true;

select
  count(*) as inactive_stores_visible_to_anon
from public.stores
where coalesce((to_jsonb(stores) ->> 'is_active')::boolean, true) is false;

select
  count(*) as inactive_weekly_schedules_visible_to_anon
from public.weekly_schedules
where coalesce((to_jsonb(weekly_schedules) ->> 'is_active')::boolean, true) is false;

select
  count(*) as public_tables_with_anon_write_privileges
from pg_tables t
where t.schemaname = 'public'
  and (
    has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'INSERT')
    or has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'UPDATE')
    or has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'DELETE')
    or has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'TRUNCATE')
  );

select
  count(*) as public_views_with_anon_write_privileges
from pg_views v
where v.schemaname = 'public'
  and (
    has_table_privilege('anon', format('%I.%I', v.schemaname, v.viewname), 'INSERT')
    or has_table_privilege('anon', format('%I.%I', v.schemaname, v.viewname), 'UPDATE')
    or has_table_privilege('anon', format('%I.%I', v.schemaname, v.viewname), 'DELETE')
  );

reset role;
set local role authenticated;

select
  count(*) as hidden_or_inactive_events_visible_to_authenticated
from public.events
where visibility is distinct from 'visible'
   or is_active is distinct from true;

select
  count(*) as public_tables_with_authenticated_write_privileges
from pg_tables t
where t.schemaname = 'public'
  and (
    has_table_privilege('authenticated', format('%I.%I', t.schemaname, t.tablename), 'INSERT')
    or has_table_privilege('authenticated', format('%I.%I', t.schemaname, t.tablename), 'UPDATE')
    or has_table_privilege('authenticated', format('%I.%I', t.schemaname, t.tablename), 'DELETE')
    or has_table_privilege('authenticated', format('%I.%I', t.schemaname, t.tablename), 'TRUNCATE')
  );

select
  count(*) as public_views_with_authenticated_write_privileges
from pg_views v
where v.schemaname = 'public'
  and (
    has_table_privilege('authenticated', format('%I.%I', v.schemaname, v.viewname), 'INSERT')
    or has_table_privilege('authenticated', format('%I.%I', v.schemaname, v.viewname), 'UPDATE')
    or has_table_privilege('authenticated', format('%I.%I', v.schemaname, v.viewname), 'DELETE')
  );

rollback;
