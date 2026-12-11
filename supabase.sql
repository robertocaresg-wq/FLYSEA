begin;
create table public.journals(
 owner uuid primary key references auth.users(id) on delete cascade,
 revision uuid not null, epoch uuid not null, payload jsonb not null
);
alter table public.journals enable row level security;
revoke all on public.journals from public,anon,authenticated;
grant select, insert, update on public.journals to authenticated;
create policy own_journal on public.journals for all to authenticated
using ((select auth.uid())=owner) with check ((select auth.uid())=owner);
insert into storage.buckets(id,name,public) values('flysea','flysea',false);
create policy own_files on storage.objects for all to authenticated
using (bucket_id='flysea' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='flysea' and (storage.foldername(name))[1]=(select auth.uid())::text);
create function public.erase_flysea() returns void language sql security definer set search_path='' as $$
 delete from auth.users where id=auth.uid();
$$;
revoke all on function public.erase_flysea() from public,anon;
grant execute on function public.erase_flysea() to authenticated;
commit;
