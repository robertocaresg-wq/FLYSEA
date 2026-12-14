create table flysea_private.device_requests(
 id uuid primary key default gen_random_uuid(),
 member uuid not null references flysea_private.members(id),
 proof bytea unique not null, label text not null, nickname text not null,
 created timestamptz not null default now(), expires timestamptz not null default now()+interval '24 hours',
 state text not null default 'Pendiente' check(state in ('Pendiente','Aprobado','Rechazado','En proceso','Conectado','Revocado')),
 session_id uuid unique);
alter table flysea_private.device_requests enable row level security;
revoke all on flysea_private.device_requests from public,anon,authenticated;
create index device_pending on flysea_private.device_requests(member,state,expires);

-- Preserve existing sessions. Subsequent user sessions must belong to approved devices.
insert into flysea_private.device_requests(member,proof,label,nickname,state,session_id)
select m.id,sha256(uuid_send(gen_random_uuid())),'Sesión anterior',m.name,'Conectado',s.id
from flysea_private.members m join auth.sessions s on s.user_id=m.owner where m.state='Autorizado';
create or replace function flysea_private.allowed() returns boolean language sql stable security definer set search_path='' as $$
 select flysea_private.session_valid() and exists(
 select from flysea_private.members m join auth.users u on m.owner=u.id and m.email=lower(u.email)
 where m.owner=auth.uid() and m.state='Autorizado' and
 (flysea_private.is_admin() or exists(select from flysea_private.device_requests d
 where d.member=m.id and d.session_id::text=auth.jwt()->>'session_id' and d.state='Conectado')))
$$;

create function public.fs_device_request(proof_key text,mail text default null,nick text default null,device text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d flysea_private.device_requests; m flysea_private.members; addr text:=lower(trim(mail)); digest bytea;
begin
 if proof_key is null or proof_key !~ '^[a-f0-9]{64}$' then raise invalid_parameter_value; end if;
 digest:=sha256(convert_to(proof_key,'UTF8'));
 select * into d from flysea_private.device_requests where proof=digest;
 if not found then
   if addr is null then return jsonb_build_object('state','Caducado'); end if;
   if addr='roberto.caresg@gmail.com' or exists(select from flysea_private.reservation where email=addr) then raise insufficient_privilege; end if;
   if coalesce(length(trim(nick)),0) not between 1 and 60 or nick ~ '[[:cntrl:]]'
    or length(addr)>254 or addr !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then raise invalid_parameter_value; end if;
   insert into flysea_private.members(email,name) values(addr,trim(nick)) on conflict(email) do nothing;
   select * into strict m from flysea_private.members where email=addr for update;
   if m.state not in ('Autorizado','Pendiente') then
     insert into flysea_private.events(email,event) values(addr,'Dispositivo denegado');
     return jsonb_build_object('state','Rechazado');
   end if;
   if (select count(*) from flysea_private.device_requests where member=m.id and created>now()-interval '10 minutes')>=5
    then return jsonb_build_object('state','Espera'); end if;
   insert into flysea_private.device_requests(member,proof,label,nickname)
   values(m.id,digest,case when device in ('iPhone','Android','iPad') then device else 'Computador' end,trim(nick)) returning * into d;
   insert into flysea_private.events(email,event) values(addr,'Solicitud de dispositivo · '||d.label||' · '||left(d.id::text,8));
   if m.state='Autorizado' and exists(select from flysea_private.push_devices) then
    begin perform flysea_private.enqueue_notice(false); exception when others then raise warning 'Notificación no disponible'; end;
   end if;
 end if;
 return jsonb_build_object('state',case when d.expires<now() then 'Caducado' else d.state end,'ref',left(d.id::text,8));
end $$;

create function public.fs_devices(request_id uuid default null, decision text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d flysea_private.device_requests; m flysea_private.members;
begin
 if not (flysea_private.is_admin() and flysea_private.allowed()) is true then raise insufficient_privilege; end if;
 if request_id is not null then
   select * into strict m from flysea_private.members where id=(select member from flysea_private.device_requests where id=request_id) for update;
   select * into strict d from flysea_private.device_requests where id=request_id for update;
   if m.owner=auth.uid() or m.email='roberto.caresg@gmail.com' then raise insufficient_privilege; end if;
   if decision='Revocado' and d.state in ('Conectado','Aprobado','En proceso') then
     delete from auth.sessions where id=d.session_id and user_id=m.owner;
   elsif decision in ('Aprobado','Rechazado') and d.state='Pendiente' and d.expires>now() and m.state in ('Autorizado','Pendiente') then
     if decision='Aprobado' then update flysea_private.members set state='Autorizado' where id=m.id; end if;
   else raise invalid_parameter_value; end if;
   update flysea_private.device_requests set state=decision where id=d.id;
   insert into flysea_private.events(email,event) values(m.email,decision||' · '||d.label||' · '||left(d.id::text,8));
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'member',r.member,'name',r.nickname,'email',u.email,
 'device',r.label,'created',r.created,'state',r.state) order by r.created desc),'[]') from flysea_private.device_requests r
 join flysea_private.members u on u.id=r.member where u.owner is distinct from auth.uid() and
 ((r.state in ('Pendiente','Aprobado','En proceso') and r.expires>now()) or
 (r.state='Conectado' and exists(select from auth.sessions where id=r.session_id))));
end $$;

create function public.fs_redeem_device(proof_key text, person uuid default null, sid uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d flysea_private.device_requests; m flysea_private.members; digest bytea:=sha256(convert_to(proof_key,'UTF8'));
begin
 select * into m from flysea_private.members where id=(select member from flysea_private.device_requests where proof=digest) for update;
 if not found or m.state<>'Autorizado' or m.email='roberto.caresg@gmail.com'
 or exists(select from flysea_private.reservation where email=m.email)
 or exists(select from flysea_private.administrators where owner=m.owner or owner=person) then return null; end if;
 select * into d from flysea_private.device_requests where proof=digest and expires>now() for update;
 if not found then return null; end if;
 if person is null and sid is null and d.state='Aprobado' then
   update flysea_private.device_requests set state='En proceso',expires=now()+interval '2 minutes' where id=d.id;
   return jsonb_build_object('email',m.email,'owner',m.owner);
 end if;
 if d.state<>'En proceso' or (m.owner is not null and m.owner<>person) or not exists(
 select from auth.users u join auth.sessions s on s.user_id=u.id where s.id=sid and u.id=person and lower(u.email)=m.email
 and u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then return null; end if;
 update flysea_private.members set owner=person where id=m.id;
 update flysea_private.device_requests set state='Conectado',session_id=sid where id=d.id;
 insert into flysea_private.events(email,event) values(m.email,'Conectado · '||d.label||' · '||left(d.id::text,8));
 return jsonb_build_object('ok',true);
end $$;

create function flysea_private.cancel_devices() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state<>'Autorizado' then
  update flysea_private.device_requests set state='Revocado' where member=new.id and state in ('Pendiente','Aprobado','En proceso','Conectado');
 end if;
 return new;
end $$;
create trigger cancel_devices after update of state on flysea_private.members for each row execute function flysea_private.cancel_devices();
revoke all on function public.fs_device_request(text,text,text,text),public.fs_devices(uuid,text),public.fs_redeem_device(text,uuid,uuid),flysea_private.cancel_devices() from public,anon,authenticated;
grant execute on function public.fs_device_request(text,text,text,text) to anon,authenticated;
grant execute on function public.fs_devices(uuid,text) to authenticated;
grant execute on function public.fs_redeem_device(text,uuid,uuid) to service_role;
create or replace function public.fs_notices(device text default null, enabled boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not (flysea_private.is_admin() and flysea_private.allowed()) is true then raise insufficient_privilege; end if;
 if enabled is true then
   if device is null or length(device)>2048 or device !~ '^https://(fcm[.]googleapis[.]com|web[.]push[.]apple[.]com|updates[.]push[.]services[.]mozilla[.]com)/[a-zA-Z0-9_:/=.%?-]+$' then raise invalid_parameter_value; end if;
   insert into flysea_private.push_devices(endpoint,owner) values(device,auth.uid())
   on conflict(endpoint) do update set owner=auth.uid(),updated=now();
 elsif enabled is false then
   delete from flysea_private.push_devices where owner=auth.uid() and endpoint=device;
 end if;
 return jsonb_build_object('key',(select public_key from flysea_private.push_config),
 'subscribed',exists(select from flysea_private.push_devices where owner=auth.uid() and endpoint=device),
 'pending',(select count(*) from flysea_private.members where state='Pendiente' or id in (select member from flysea_private.device_requests where state='Pendiente' and expires>now())));
end $$;
create or replace function public.fs_access(picture text default null, drive_seconds int default null, panel boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare addr text; m flysea_private.members; admin boolean:=flysea_private.is_admin();
begin
 select lower(email) into addr from auth.users where id=auth.uid();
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
