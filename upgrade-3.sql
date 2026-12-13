create unique index one_admin on flysea_private.administrators ((true));
create table flysea_private.reservation(email text primary key);
create table flysea_private.restrictions(
 owner uuid primary key references auth.users on delete cascade,
 state text not null check(state in ('Bloqueada','Desactivada'))
);
revoke all on flysea_private.reservation,flysea_private.restrictions from public,anon,authenticated;
create function flysea_private.enroll() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.email_confirmed_at is not null and new.deleted_at is null and exists
 (select from flysea_private.reservation where email=lower(new.email)) then
   insert into flysea_private.administrators values(new.id) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function flysea_private.enroll() from public,anon,authenticated;
create trigger enroll after insert or update of email_confirmed_at,email on auth.users
 for each row execute function flysea_private.enroll();

create function flysea_private.allowed() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
 and (s.not_after is null or s.not_after>now()) and u.deleted_at is null
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 and not exists(select from flysea_private.restrictions where owner=u.id))
$$;
revoke all on function flysea_private.allowed() from public,anon;
grant execute on function flysea_private.allowed() to authenticated;
create policy active_only on public.journals as restrictive for all to authenticated
 using ((select flysea_private.allowed()));
create policy active_only on storage.objects as restrictive for all to authenticated
 using (bucket_id<>'flysea' or (select flysea_private.allowed()));

create or replace function public.erase_flysea() returns void language sql security definer set search_path='' as $$
 delete from auth.users where id=auth.uid() and flysea_private.allowed();
$$;

create function public.flysea_count() returns bigint language sql stable security definer set search_path='' as $$
 select count(*) from auth.users where deleted_at is null
$$;
grant execute on function public.flysea_count() to anon,authenticated;

create function public.flysea_state(target uuid, desired text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not flysea_private.is_admin() or target=auth.uid() or not exists
 (select from auth.users where id=target and deleted_at is null for update)
 then raise insufficient_privilege; end if;
 if desired='Activa' then
   update auth.users set banned_until=null where id=target and banned_until='9999-12-31 00:00:00+00' and exists(select from flysea_private.restrictions where owner=target);
   delete from flysea_private.restrictions where owner=target;
 else
   update auth.users set banned_until='9999-12-31 00:00:00+00' where id=target and (banned_until is null or banned_until<=now());
   insert into flysea_private.restrictions values(target,desired)
   on conflict(owner) do update set state=excluded.state;
 end if;
end $$;
revoke all on function public.flysea_state(uuid,text) from public,anon;
grant execute on function public.flysea_state(uuid,text) to authenticated;
create or replace function flysea_private.is_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
   select 1 from flysea_private.administrators a
   join auth.users u on u.id=a.owner
   join flysea_private.reservation r on r.email=lower(u.email)
   join auth.sessions s on s.user_id=u.id
   where a.owner=auth.uid() and u.email_confirmed_at is not null
     and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
     and s.id::text=auth.jwt()->>'session_id'
     and (s.not_after is null or s.not_after>now())
 )
$$;

create or replace function public.flysea_profile(new_name text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if not flysea_private.allowed() then raise insufficient_privilege; end if;
 if new_name is not null then
   insert into flysea_private.profiles(owner,display_name)
   values(me,regexp_replace(new_name,'^[[:space:]]+|[[:space:]]+$','','g'))
   on conflict(owner) do update set display_name=excluded.display_name;
 end if;
 return jsonb_build_object('name',(select display_name from flysea_private.profiles where owner=me),
                           'admin',flysea_private.is_admin());
end $$;

create or replace function public.flysea_directory(page_number integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not flysea_private.is_admin() then raise insufficient_privilege; end if;
 return jsonb_build_object(
   'total',(select count(*) from auth.users where deleted_at is null),
   'users',coalesce((select jsonb_agg(entry) from (
     select u.id,r.state,p.display_name as name,u.email,u.created_at as registered,u.last_sign_in_at as last_access,
       case when r.state is not null then r.state when u.banned_until>now() then 'Suspendida'
            when u.email_confirmed_at is null then 'Pendiente'
            else 'Activa' end as status
     from auth.users u left join flysea_private.profiles p on p.owner=u.id
     left join flysea_private.restrictions r on r.owner=u.id
     where u.deleted_at is null order by u.created_at desc,u.id
     limit 25 offset (greatest(page_number,0)::bigint * 25)
   ) entry),'[]'::jsonb));
end $$;
