create table public.flysea_tide_cache (
 port text primary key, requested date not null, payload jsonb
);
alter table public.flysea_tide_cache enable row level security;
revoke all on public.flysea_tide_cache from public,anon,authenticated;
grant select,insert,update on public.flysea_tide_cache to service_role;
create function public.flysea_tide_credential() returns text language sql security definer set search_path='' as $$
 select decrypted_secret from vault.decrypted_secrets where name='TIDES_WATCH_API_KEY'
$$;
revoke all on function public.flysea_tide_credential() from public, anon, authenticated;
grant execute on function public.flysea_tide_credential() to service_role;