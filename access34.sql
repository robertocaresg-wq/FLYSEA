create table flysea_private.members(
 id uuid primary key default gen_random_uuid(), email text unique not null,
 owner uuid unique, name text not null, registered timestamptz default now(),
 state text not null default 'Pendiente' check(state in ('Pendiente','Autorizado','Rechazado','Bloqueado','Desactivado')),
 seen timestamptz, visits int default 0, photo text, drive_until timestamptz);
create table flysea_private.events(
 at timestamptz default clock_timestamp(), actor uuid default auth.uid(), email text, event text);
create index on flysea_private.events(at desc);
revoke all on flysea_private.members,flysea_private.events from public,anon,authenticated;
alter table flysea_private.members enable row level security;
alter table flysea_private.events enable row level security;
insert into flysea_private.members(email,owner,name,registered,state)
select lower(u.email),u.id,coalesce(p.display_name,'Roberto'),u.created_at,'Autorizado'
from auth.users u join flysea_private.administrators a on a.owner=u.id
left join flysea_private.profiles p on p.owner=u.id
where lower(u.email)='roberto.caresg@gmail.com' and u.email_confirmed_at is not null;
do $$begin if not exists(select from flysea_private.members) then raise exception 'Missing verified administrator'; end if; end$$;

alter function flysea_private.allowed() rename to session_valid;
create function flysea_private.allowed() returns boolean language sql stable security definer set search_path='' as $$
select flysea_private.session_valid() and exists(select from flysea_private.members m join auth.users u on m.owner=u.id and m.email=lower(u.email)
where m.owner=auth.uid() and m.state='Autorizado')
$$;
revoke all on function flysea_private.allowed() from public,anon;
grant execute on function flysea_private.allowed() to authenticated;
alter policy active_only on public.journals using ((select flysea_private.allowed()));
alter policy active_only on storage.objects using (bucket_id<>'flysea' or (select flysea_private.allowed()));
revoke execute on function public.flysea_state(uuid,text),public.fs_guest(uuid,text),public.flysea_count() from public,anon,authenticated;

create function public.fs_request(mail text, nickname text) returns boolean language plpgsql security definer set search_path='' as $$
declare addr text:=lower(trim(mail)); st text;
begin
 if nickname ~ '[[:cntrl:]]' or addr is null or length(addr)>254 or addr !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or coalesce(length(trim(nickname)),0) not between 1 and 60 then raise invalid_parameter_value; end if;
 insert into flysea_private.members(email,name) values(addr,trim(nickname)) on conflict(email) do nothing;
 select state into st from flysea_private.members where email=addr;
 if st='Autorizado' then return true; end if;
 insert into flysea_private.events(email,event) values(addr,'Solicitud · '||st);
 return false;
end $$;

create function public.fs_access(picture text default null, drive_seconds int default null, panel boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare addr text; m flysea_private.members; admin boolean:=flysea_private.is_admin();
begin
 select lower(email) into addr from auth.users where id=auth.uid();
 if flysea_private.session_valid() then
 update flysea_private.members set owner=auth.uid()
 where owner is null and email=addr and state='Autorizado';
 end if;
 if not flysea_private.allowed() or (panel and not admin) then
 insert into flysea_private.events(email,event) values(addr,case when panel then 'Panel denegado' else 'Acceso denegado' end);
 return null;
 end if;
 if picture is not null and (length(picture)>65000 or picture !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then raise invalid_parameter_value; end if;
 update flysea_private.members set visits=visits+case when seen is null or seen<now()-interval '30 minutes' then 1 else 0 end,
 seen=now(),photo=coalesce(picture,photo),drive_until=case when drive_seconds is null then drive_until else now()+make_interval(secs=>greatest(0,least(3600,drive_seconds))) end
 where owner=auth.uid() and state='Autorizado' returning * into m;
 if not found then return null; end if;
 insert into flysea_private.profiles(owner,display_name) values(auth.uid(),m.name) on conflict(owner) do nothing;
 return jsonb_build_object('admin',admin,'photo',m.photo);
end $$;

create function public.fs_manage(person uuid default null, desired text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare m flysea_private.members;
begin
 if not flysea_private.is_admin() or not flysea_private.allowed() then
 insert into flysea_private.events(email,event) select email,'Administración denegada' from auth.users where id=auth.uid();
 return null;
 end if;
 if person is not null then
 select * into strict m from flysea_private.members where id=person for update;
 if m.owner=auth.uid() or desired='Pendiente' then raise insufficient_privilege; end if;
 update flysea_private.members set state=desired,drive_until=null where id=person;
 if desired<>'Autorizado' then
 delete from auth.sessions where user_id in (select id from auth.users where id=m.owner or lower(email)=m.email);
 end if;
 insert into flysea_private.events(email,event) values(m.email,m.state||' → '||desired);
 end if;
 return jsonb_build_object('users',(select jsonb_agg(row_to_json(t)) from (
 select m.id,m.owner,m.email,coalesce(p.display_name,m.name) name,m.registered,m.state,m.seen,m.visits,m.photo,
 coalesce(m.drive_until>now(),false) drive,coalesce(m.seen>now()-interval '90 seconds',false) online
 from flysea_private.members m left join flysea_private.profiles p using(owner) order by m.state='Pendiente' desc,m.registered desc)t),
 'events',(select jsonb_agg(t) from (select * from flysea_private.events order by at desc limit 150)t));
end $$;
revoke all on function public.fs_request(text,text),public.fs_access(text,int,boolean),public.fs_manage(uuid,text) from public,anon,authenticated;
grant execute on function public.fs_request(text,text) to anon,authenticated;
grant execute on function public.fs_access(text,int,boolean),public.fs_manage(uuid,text) to authenticated;
