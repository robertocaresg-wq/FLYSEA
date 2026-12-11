-- Ejecutar una vez después de supabase.sql, con el propietario de la base.
begin;
create schema flysea_private;
revoke all on schema flysea_private from public,anon,authenticated;
create table flysea_private.profiles(
  owner uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 70
    and display_name !~ '[[:cntrl:]]')
);
create table flysea_private.administrators(
  owner uuid primary key references auth.users(id) on delete cascade
);
revoke all on all tables in schema flysea_private from public,anon,authenticated;

create function flysea_private.is_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
   select 1 from flysea_private.administrators a
   join auth.users u on u.id=a.owner
   join auth.sessions s on s.user_id=u.id
   where a.owner=auth.uid() and u.email_confirmed_at is not null
     and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
     and s.id::text=auth.jwt()->>'session_id'
     and (s.not_after is null or s.not_after>now())
 )
$$;

create function public.flysea_profile(new_name text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise insufficient_privilege; end if;
 if new_name is not null then
   insert into flysea_private.profiles(owner,display_name)
   values(me,regexp_replace(new_name,'^[[:space:]]+|[[:space:]]+$','','g'))
   on conflict(owner) do update set display_name=excluded.display_name;
 end if;
 return jsonb_build_object('name',(select display_name from flysea_private.profiles where owner=me),
                           'admin',flysea_private.is_admin());
end $$;

create function public.flysea_directory(page_number integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not flysea_private.is_admin() then raise insufficient_privilege; end if;
 return jsonb_build_object(
   'total',(select count(*) from auth.users where deleted_at is null),
   'users',coalesce((select jsonb_agg(entry) from (
     select p.display_name as name,u.email,u.created_at as registered,u.last_sign_in_at as last_access,
       case when u.banned_until>now() then 'Suspendida'
            when u.email_confirmed_at is null then 'Pendiente'
            else 'Activa' end as status
     from auth.users u left join flysea_private.profiles p on p.owner=u.id
     where u.deleted_at is null order by u.created_at desc,u.id
     limit 25 offset (greatest(page_number,0)::bigint * 25)
   ) entry),'[]'::jsonb));
end $$;
revoke all on function flysea_private.is_admin() from public,anon,authenticated;
revoke all on function public.flysea_profile(text),public.flysea_directory(integer) from public,anon;
grant execute on function public.flysea_profile(text),public.flysea_directory(integer) to authenticated;
commit;
