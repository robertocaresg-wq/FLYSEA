create schema fs31;
revoke all on schema fs31 from public,anon,authenticated;
create table fs31.guests(id uuid primary key default gen_random_uuid(),token bytea unique not null,name text,created timestamptz default now(),seen timestamptz default now(),state text default 'Activo');
create table fs31.views(visitor uuid,at_time timestamptz default now(),seen timestamptz default now(),device text,section text);
create index on fs31.views(visitor,at_time desc);
create index on fs31.views(at_time);
create table fs31.audit(at_time timestamptz default now(),actor uuid,target uuid,operation text);
alter table fs31.guests enable row level security;
alter table fs31.views enable row level security;
alter table fs31.audit enable row level security;
create function public.fs_guest(secret uuid, nickname text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g fs31.guests;
begin
 if nickname is not null and length(trim(nickname)) between 1 and 70 then
 insert into fs31.guests(token,name) values(sha256(uuid_send(secret)),trim(nickname))
 on conflict(token) do update set name=excluded.name where guests.state='Activo';
 end if;
 update fs31.guests set seen=now() where token=sha256(uuid_send(secret)) returning * into g;
 return jsonb_build_object('name',g.name,'state',g.state);
end $$;

create function public.fs_visit(secret uuid,device_name text,area text,event_type text) returns void
language plpgsql security definer set search_path='' as $$
declare v uuid:=encode(substr(sha256(uuid_send(secret)),1,16),'hex')::uuid;
begin
 if event_type='forget' then delete from fs31.views where visitor=v; return; end if;
 if v is null or device_name not in ('iPhone','Android','Computador','iPad') or area not in ('Inicio','Mar','Mosca','Perfil','GPS','Recorrido','Capturas','Licencias') or area is null or device_name is null then raise invalid_parameter_value; end if;
 if event_type='pulse' then
 update fs31.views set seen=now() where visitor=v and at_time=(select max(at_time) from fs31.views where visitor=v);
 elsif event_type='view' and not exists(select from fs31.views where visitor=v and section=area and at_time>now()-interval '3 seconds') then
 insert into fs31.views(visitor,device,section) values(v,device_name,area);
 end if;
end $$;

create function public.fs_admin(action_name text default 'read',person uuid default null,nickname text default null) returns jsonb
language plpgsql security definer set search_path='' set timezone='America/Santiago' as $$
begin
 if not flysea_private.is_admin() then raise insufficient_privilege; end if;
 if action_name in ('Activo','Bloqueado','Eliminar','Modificar') then
 update fs31.guests set
 state=case when action_name='Modificar' then state else action_name end,
 name=case when action_name='Eliminar' then null when action_name='Modificar' then trim(nickname) else name end
 where id=person and state<>'Eliminar' and (action_name<>'Modificar' or length(trim(nickname)) between 1 and 70);
 if not found then raise invalid_parameter_value; end if;
 insert into fs31.audit values(now(),auth.uid(),person,action_name);
 end if;
 return jsonb_build_object(
 'profiles',(select coalesce(jsonb_agg(to_jsonb(g)),'[]') from (select id,name,state,created,seen from fs31.guests where state<>'Eliminar' order by created desc) g),
 'audit',(select coalesce(jsonb_agg(a),'[]') from (select * from fs31.audit order by at_time desc limit 100) a),
 'accounts',(select count(*) from auth.users where deleted_at is null),
 'stats',(select jsonb_build_object('Visitantes únicos',count(distinct visitor),'Activos · 5 min',count(distinct visitor) filter(where seen>now()-interval '5 minutes'),'Hoy',count(*) filter(where at_time>=current_date),'Semana',count(*) filter(where at_time>=date_trunc('week',now())),'Mes',count(*) filter(where at_time>=date_trunc('month',now())),'Visitas por visitante',round(count(*)::numeric/nullif(count(distinct visitor),0),2),'Primer acceso',min(at_time),'Último acceso',max(seen)) from fs31.views),
 'days',(select jsonb_object_agg(d,n) from (select at_time::date d,count(*) n from fs31.views group by 1) t),
 'devices',(select jsonb_object_agg(device,n) from (select device,count(distinct visitor) n from fs31.views group by 1) t),
 'sections',(select jsonb_object_agg(section,n) from (select section,count(*) n from fs31.views group by 1) t));
end $$;
revoke execute on function public.flysea_count(),public.fs_admin(text,uuid,text) from public,anon;
grant execute on function public.fs_admin(text,uuid,text) to authenticated;
grant execute on function public.fs_visit(uuid,text,text,text),public.fs_guest(uuid,text) to anon,authenticated;
create extension if not exists pg_cron;
select cron.schedule('fs31-retention','15 3 * * *',$job$delete from fs31.views where at_time<now()-interval '90 days'$job$);
