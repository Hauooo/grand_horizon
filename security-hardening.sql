-- Apply after the existing schema/data migrations. Safe to re-run.
begin;

alter table public.seasons enable row level security;
alter table public.stores enable row level security;
alter table public.venues enable row level security;
alter table public.events enable row level security;

do $$
begin
  if to_regclass('public.weekly_schedules') is not null then
    execute 'alter table public.weekly_schedules enable row level security';
  end if;
end
$$;

-- Remove public-role policies first so old permissive policies cannot widen access.
do $$
declare
  policy_row record;
begin
  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any (array['seasons', 'stores', 'venues', 'events', 'weekly_schedules'])
      and roles && array['anon', 'authenticated', 'public']::name[]
  loop
    execute format(
      'drop policy %I on %I.%I',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );
  end loop;
end
$$;

create policy seasons_public_read
  on public.seasons
  for select
  to anon, authenticated
  using (slug <> '' and status <> '');

create policy stores_public_read
  on public.stores
  for select
  to anon, authenticated
  using (coalesce((to_jsonb(stores) ->> 'is_active')::boolean, true) is true);

create policy venues_public_read
  on public.venues
  for select
  to anon, authenticated
  using (
    is_active is true
    and (
      store_id is null
      or exists (
        select 1
        from public.stores st
        where st.id = venues.store_id
          and coalesce((to_jsonb(st) ->> 'is_active')::boolean, true) is true
      )
    )
  );

create policy events_public_read
  on public.events
  for select
  to anon, authenticated
  using (
    visibility = 'visible'
    and is_active is true
    and exists (
      select 1
      from public.stores st
      where st.id = events.store_id
        and coalesce((to_jsonb(st) ->> 'is_active')::boolean, true) is true
    )
    and (
      venue_id is null
      or exists (
        select 1
        from public.venues v
        where v.id = events.venue_id
          and v.is_active is true
      )
    )
  );

do $$
begin
  if to_regclass('public.weekly_schedules') is not null then
    execute $policy$
      create policy weekly_schedules_public_read
        on public.weekly_schedules
        for select
        to anon, authenticated
        using (
          coalesce((to_jsonb(weekly_schedules) ->> 'is_active')::boolean, true) is true
          and exists (
            select 1
            from public.stores st
            where (
                st.id::text = to_jsonb(weekly_schedules) ->> 'store_id'
                or st.slug = to_jsonb(weekly_schedules) ->> 'store_slug'
              )
              and coalesce((to_jsonb(st) ->> 'is_active')::boolean, true) is true
          )
        )
    $policy$;
  end if;
end
$$;

drop view if exists public.season_event_summary;
create view public.season_event_summary
with (security_invoker = true)
as
select
  e.id,
  s.slug as season_slug,
  s.name as season_name,
  st.name as store_name,
  e.event_type,
  e.title,
  e.date,
  e.date_tbd,
  e.status,
  e.visibility,
  coalesce(v.address, 'Location to be confirmed') as address,
  coalesce(v.state, st.region, 'TBC') as state,
  coalesce(v.country, st.country, 'Malaysia') as country,
  e.maps_url as google_maps_url,
  case
    when e.event_type = 'regional' then false
    when v.is_verified is not null then v.is_verified
    else true
  end as is_verified
from public.events e
join public.seasons s on s.id = e.season_id
join public.stores st on st.id = e.store_id
left join public.venues v on v.id = e.venue_id
where e.visibility = 'visible'
  and e.is_active is true
  and coalesce((to_jsonb(st) ->> 'is_active')::boolean, true) is true
  and (e.venue_id is null or (v.id is not null and v.is_active is true));

drop view if exists public.store_detail_summary;
create view public.store_detail_summary
with (security_invoker = true)
as
select
  e.id,
  st.name as store_name,
  st.slug as store_slug,
  s.slug as season_slug,
  s.name as season_name,
  e.event_type,
  e.title,
  e.date,
  e.date_tbd,
  e.status,
  coalesce(v.address, 'Venue address to be confirmed') as address,
  coalesce(v.state, st.region, 'TBC') as state,
  coalesce(v.country, st.country, 'Malaysia') as country,
  e.maps_url as google_maps_url,
  e.format,
  e.entry_fee,
  e.registration_window,
  e.round1_time,
  e.registration_url,
  e.poster_url,
  e.prize_structure,
  e.highlights,
  e.external_url
from public.events e
join public.seasons s on s.id = e.season_id
join public.stores st on st.id = e.store_id
left join public.venues v on v.id = e.venue_id
where e.event_type in ('store_championship', 'regional')
  and e.visibility = 'visible'
  and e.is_active is true
  and coalesce((to_jsonb(st) ->> 'is_active')::boolean, true) is true
  and (e.venue_id is null or (v.id is not null and v.is_active is true));

drop view if exists public.weekly_schedule_summary;
do $$
begin
  if to_regclass('public.weekly_schedules') is not null then
    execute $view$
      create view public.weekly_schedule_summary
      with (security_invoker = true)
      as
      select
        (to_jsonb(ws) ->> 'day_of_week')::integer as day_of_week,
        case (to_jsonb(ws) ->> 'day_of_week')::integer
          when 0 then 'Sunday'
          when 1 then 'Monday'
          when 2 then 'Tuesday'
          when 3 then 'Wednesday'
          when 4 then 'Thursday'
          when 5 then 'Friday'
          when 6 then 'Saturday'
        end as day_name,
        to_jsonb(ws) ->> 'start_time' as start_time,
        to_jsonb(ws) ->> 'end_time' as end_time,
        to_jsonb(ws) ->> 'notes' as notes,
        st.name as store_name,
        st.slug as store_slug,
        coalesce(to_jsonb(ws) ->> 'state', st.region, 'TBC') as state
      from public.weekly_schedules ws
      join public.stores st
        on st.id::text = to_jsonb(ws) ->> 'store_id'
        or st.slug = to_jsonb(ws) ->> 'store_slug'
      where coalesce((to_jsonb(ws) ->> 'is_active')::boolean, true) is true
        and coalesce((to_jsonb(st) ->> 'is_active')::boolean, true) is true
    $view$;
  end if;
end
$$;

grant usage on schema public to anon, authenticated;
grant select on table
  public.seasons,
  public.stores,
  public.venues,
  public.events,
  public.season_event_summary,
  public.store_detail_summary
to anon, authenticated;

do $$
begin
  if to_regclass('public.weekly_schedules') is not null then
    execute 'grant select on table public.weekly_schedules, public.weekly_schedule_summary to anon, authenticated';
  end if;
end
$$;

do $$
declare
  table_row record;
begin
  for table_row in
    select schemaname, tablename
    from pg_tables
    where schemaname = 'public'
  loop
    execute format(
      'revoke insert, update, delete, truncate on table %I.%I from public, anon, authenticated',
      table_row.schemaname,
      table_row.tablename
    );
  end loop;
end
$$;

revoke insert, update, delete
  on table public.season_event_summary, public.store_detail_summary
  from public, anon, authenticated;

do $$
begin
  if to_regclass('public.weekly_schedule_summary') is not null then
    execute 'revoke insert, update, delete on table public.weekly_schedule_summary from public, anon, authenticated';
  end if;
end
$$;

commit;
