create table public.flysea_tide_batches (
  port text primary key, booked date not null, upgraded boolean not null
);
alter table public.flysea_tide_batches enable row level security;
revoke all on public.flysea_tide_batches from public,anon,authenticated;
create function public.flysea_tide_book(p_port text) returns integer
language plpgsql security definer set search_path='' as $$
declare
  d date := (now() at time zone 'UTC')::date;
  prev public.flysea_tide_cache%rowtype;
  credits integer;
begin
  perform pg_advisory_xact_lock(36002167);
  select * into prev from public.flysea_tide_cache where port=p_port;
  if (prev.payload->>'days')::int=35 and (prev.payload->>'batch')::date>d-8 then return 0; end if;
  if exists(select from public.flysea_tide_batches where port=p_port and booked=d) then return 0; end if;
  -- Each point has two base credits. Allow 25 extra credits per UTC day.
  select coalesce(sum(case when upgraded then 5 else 3 end),0) into credits
    from public.flysea_tide_batches where booked=d;
  if credits + (case when prev.requested=d then 5 else 3 end) <=25 then
    insert into public.flysea_tide_batches(port,booked,upgraded) values(p_port,d,coalesce(prev.requested=d,false))
      on conflict(port) do update set booked=d,upgraded=excluded.upgraded;
    insert into public.flysea_tide_cache(port,requested) values(p_port,d)
      on conflict(port) do update set requested=d;
    return 35;
  end if;
  if prev.requested=d or (prev.payload->>'days')::int=35 and (prev.payload->>'batch')::date>d-14 then return 0; end if;
  insert into public.flysea_tide_cache(port,requested) values(p_port,d)
    on conflict(port) do update set requested=d;
  return 14;
end $$;
revoke all on function public.flysea_tide_book(text) from public,anon,authenticated;
grant execute on function public.flysea_tide_book(text) to service_role;