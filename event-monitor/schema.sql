
create schema flysea_event_private;
revoke all on schema flysea_event_private from public,anon,authenticated;
create table flysea_event_private.devices (
 endpoint text primary key, owner uuid not null, session_id uuid not null,
 p256dh text not null, auth_key text not null,
 lat numeric(4,1) not null check(lat between -90 and 90), lon numeric(5,1) not null check(lon between -180 and 180),
 enrolled_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table flysea_event_private.events (
 id text primary key, mag real not null, lat real not null, lon real not null,
 occurred timestamptz not null, place text not null
);
create table flysea_event_private.status (singleton boolean primary key default true check(singleton), checked_at timestamptz not null);
create table flysea_event_private.deliveries (endpoint text not null,event_id text not null,created_at timestamptz not null default now(),primary key(endpoint,event_id));
create table flysea_event_private.tickets (ticket uuid primary key, created_at timestamptz default now());
alter table flysea_event_private.devices enable row level security;
alter table flysea_event_private.events enable row level security;
alter table flysea_event_private.status enable row level security;
alter table flysea_event_private.deliveries enable row level security;
alter table flysea_event_private.tickets enable row level security;
create function flysea_event_private.settings(device text,p256 text,secret text,lat numeric,lon numeric,onoff boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 if me is null or sid is null or not flysea_private.allowed() then raise insufficient_privilege; end if;
 if onoff is true then
  if device is null or length(device)>2048 or device !~ '^https://(fcm[.]googleapis[.]com|web[.]push[.]apple[.]com|updates[.]push[.]services[.]mozilla[.]com)/[a-zA-Z0-9_:/=.%?&+-]+$'
    or p256 is null or p256 !~ '^[A-Za-z0-9_-]{87}$' or secret is null or secret !~ '^[A-Za-z0-9_-]{22}$'
    or lat is null or lon is null or lat not between -90 and 90 or lon not between -180 and 180 then raise invalid_parameter_value; end if;
  insert into flysea_event_private.devices(endpoint,owner,session_id,p256dh,auth_key,lat,lon)
  values(device,me,sid,p256,secret,round(lat,1),round(lon,1))
  on conflict(endpoint) do update set owner=excluded.owner,session_id=excluded.session_id,p256dh=excluded.p256dh,auth_key=excluded.auth_key,lat=excluded.lat,lon=excluded.lon,updated_at=now(),enrolled_at=case when devices.owner=excluded.owner and devices.session_id=excluded.session_id then devices.enrolled_at else now() end;
 elsif onoff is false then
  delete from flysea_event_private.devices d where d.owner=me and d.session_id=sid and (device is null or d.endpoint=device);
 end if;
 return jsonb_build_object('key',(select public_key from flysea_private.push_config),'subscribed',exists(select 1 from flysea_event_private.devices d where d.owner=me and d.session_id=sid and d.endpoint=device));
end $$;
create function public.fs_event_settings(device text default null,p256 text default null,secret text default null,lat numeric default null,lon numeric default null,onoff boolean default null) returns jsonb language sql set search_path='' as $$select flysea_event_private.settings(device,p256,secret,lat,lon,onoff)$$;
create function flysea_event_private.read_events() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not flysea_private.allowed() then raise insufficient_privilege; end if;
 return jsonb_build_object('checked_at',(select checked_at from flysea_event_private.status),'events',coalesce((select jsonb_agg(to_jsonb(e) order by occurred desc) from flysea_event_private.events e where occurred>now()-interval '6 hours'),'[]'::jsonb));
end $$;
create function public.fs_event_read() returns jsonb language sql set search_path='' as $$select flysea_event_private.read_events()$$;
create function flysea_event_private.consume(ticket_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from flysea_event_private.tickets where ticket=ticket_id and created_at>now()-interval '5 minutes';
 return found;
end $$;
create function public.fs_event_consume(ticket_id uuid) returns boolean language sql set search_path='' as $$select flysea_event_private.consume(ticket_id)$$;
create function flysea_event_private.ingest(payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if jsonb_typeof(payload)<>'array' or jsonb_array_length(payload)>3000 then raise invalid_parameter_value; end if;
 insert into flysea_event_private.events(id,mag,lat,lon,occurred,place)
 select id,mag,lat,lon,occurred,left(place,200) from jsonb_to_recordset(payload) as e(id text,mag real,lat real,lon real,occurred timestamptz,place text)
 where id ~ '^[A-Za-z0-9_-]{1,100}$' and mag between 4.5 and 10 and lat between -90 and 90 and lon between -180 and 180 and occurred between now()-interval '24 hours' and now()+interval '2 minutes'
 on conflict(id) do update set mag=excluded.mag,lat=excluded.lat,lon=excluded.lon,occurred=excluded.occurred,place=excluded.place;
 delete from flysea_event_private.events where occurred<now()-interval '24 hours';
 delete from flysea_event_private.deliveries where created_at<now()-interval '2 days';
 delete from flysea_event_private.devices where updated_at<now()-interval '7 days';
 insert into flysea_event_private.status(singleton,checked_at) values(true,now()) on conflict(singleton) do update set checked_at=excluded.checked_at;
 with pairs as (
 select d.endpoint,e.id,e.mag,e.place,e.occurred,d.p256dh,d.auth_key,round(6371*acos(least(1.0,greatest(-1.0,sin(radians(d.lat))*sin(radians(e.lat))+cos(radians(d.lat))*cos(radians(e.lat))*cos(radians(d.lon-e.lon))))))::int km
 from flysea_event_private.devices d join auth.sessions s on s.id=d.session_id and s.user_id=d.owner cross join flysea_event_private.events e
 where s.id=d.session_id and s.user_id=d.owner and (s.not_after is null or s.not_after>now()) and e.occurred>=d.enrolled_at and e.occurred>now()-interval '45 minutes'
 and not exists(select 1 from flysea_private.restrictions r where r.owner=d.owner)
 and (exists(select 1 from flysea_private.administrators a where a.owner=d.owner) or exists(select 1 from flysea_private.device_requests req join flysea_private.members mem on mem.id=req.member where mem.owner=d.owner and req.session_id=d.session_id and req.state='Conectado'))
 ), chosen as (
 select * from pairs where (mag>=5 and km<=200) or (mag>=4.5 and km<=75)
 ), claimed as (
 insert into flysea_event_private.deliveries(endpoint,event_id) select endpoint,id from chosen on conflict do nothing returning endpoint,event_id
 )
 select jsonb_build_object('public_key',c.public_key,'jwk',v.decrypted_secret,'targets',coalesce((select jsonb_agg(jsonb_build_object('endpoint',p.endpoint,'id',p.id,'mag',p.mag,'km',p.km,'occurred',p.occurred,'keys',jsonb_build_object('p256dh',p.p256dh,'auth',p.auth_key))) from chosen p join claimed k on k.endpoint=p.endpoint and k.event_id=p.id),'[]'::jsonb)) into result
 from flysea_private.push_config c join vault.decrypted_secrets v on v.id=c.vault_id;
 return result;
end $$;
create function public.fs_event_ingest(payload jsonb) returns jsonb language sql set search_path='' as $$select flysea_event_private.ingest(payload)$$;
create function flysea_event_private.schedule_check() returns bigint language plpgsql security definer set search_path='' as $$
declare t uuid:=gen_random_uuid();
begin
 delete from flysea_event_private.tickets where created_at<now()-interval '5 minutes';
 insert into flysea_event_private.tickets(ticket) values(t);
 return net.http_post(url:='https://yzdqxircvlkjpdhcjimw.supabase.co/functions/v1/flysea-event-monitor',headers:='{"Content-Type":"application/json"}'::jsonb,body:=jsonb_build_object('ticket',t),timeout_milliseconds:=25000);
end $$;
revoke execute on all functions in schema flysea_event_private from public,anon,authenticated,service_role;
revoke execute on function public.fs_event_settings(text,text,text,numeric,numeric,boolean),public.fs_event_read(),public.fs_event_consume(uuid),public.fs_event_ingest(jsonb) from public,anon,authenticated,service_role;
grant usage on schema flysea_event_private to authenticated,service_role;
grant execute on function public.fs_event_settings(text,text,text,numeric,numeric,boolean),public.fs_event_read(),flysea_event_private.settings(text,text,text,numeric,numeric,boolean),flysea_event_private.read_events() to authenticated;
grant execute on function public.fs_event_consume(uuid),public.fs_event_ingest(jsonb),flysea_event_private.consume(uuid),flysea_event_private.ingest(jsonb) to service_role;
