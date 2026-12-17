create schema flysea_revista;
revoke all on schema flysea_revista from public,anon,authenticated;
create table flysea_revista.editions(volume integer primary key,published date not null,file_id text unique not null,visible boolean default true);
create table flysea_revista.reads(owner uuid,volume integer references flysea_revista.editions,primary key(owner,volume));
create table flysea_revista.devices(endpoint text primary key,owner uuid not null,sid uuid not null,p256 text not null,secret text not null,enabled boolean not null);
create table flysea_revista.deliveries(id uuid primary key default gen_random_uuid(),endpoint text,volume integer,code integer,attempts integer default 1,unique(endpoint,volume));
create table flysea_revista.tickets(id uuid primary key default gen_random_uuid(),created timestamptz default now());

create function public.fs_revista(device text default null,p256 text default null,secret text default null,onoff boolean default null,opened integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); sessionid uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 if me is null or sessionid is null or flysea_private.allowed() is not true then raise insufficient_privilege; end if;
 if onoff is true then
  if device is null or length(device)>2048 or device !~ '^https://(fcm[.]googleapis[.]com|web[.]push[.]apple[.]com|updates[.]push[.]services[.]mozilla[.]com)/[a-zA-Z0-9_:/=.%?&+-]+$'
   or p256 is null or p256 !~ '^[A-Za-z0-9_-]{87}$' or secret is null or secret !~ '^[A-Za-z0-9_-]{22}$' then raise invalid_parameter_value; end if;
  insert into flysea_revista.devices values(device,me,sessionid,p256,secret,true)
   on conflict(endpoint) do update set owner=excluded.owner,sid=excluded.sid,p256=excluded.p256,secret=excluded.secret,enabled=true;
 elsif onoff is false then
  update flysea_revista.devices set enabled=false where owner=me and (endpoint=device or sid=sessionid);
 end if;
 if opened is not null then
  insert into flysea_revista.reads select me,volume from flysea_revista.editions where visible and volume=opened on conflict do nothing;
 end if;
 return jsonb_build_object('key',(select public_key from flysea_private.push_config),
 'enabled',exists(select from flysea_revista.devices where owner=me and sid=sessionid and enabled and endpoint=device),
 'items',coalesce((select jsonb_agg(jsonb_build_object('volume',e.volume,'date',e.published,'file',e.file_id,
 'pending',e.volume>=2 and r.owner is null) order by e.published desc,e.volume desc)
 from flysea_revista.editions e left join flysea_revista.reads r on r.volume=e.volume and r.owner=me where e.visible),'[]'::jsonb));
end $$;
revoke all on function public.fs_revista from public,anon;
grant execute on function public.fs_revista to authenticated;

create function public.fs_revista_ticket(ticket uuid) returns boolean language sql security definer set search_path='' as $$
 with used as (delete from flysea_revista.tickets where id=ticket and created>now()-interval '2 minutes' returning id)
 select exists(select from used)
$$;
create function public.fs_revista_sync(items jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare jobs jsonb;
begin
 perform pg_advisory_xact_lock(17122026002);
 update flysea_revista.editions set visible=false where visible and not exists(select from jsonb_array_elements(items) i where (i->>'volume')::integer=volume);
 insert into flysea_revista.editions(volume,published,file_id)
 select * from jsonb_to_recordset(items) as i(volume integer,published date,file_id text)
 on conflict(volume) do update set visible=true,file_id=excluded.file_id,published=excluded.published
 where not editions.visible or editions.file_id<>excluded.file_id or editions.published<>excluded.published;
 with eligible as (
 select d.*,e.volume,count(*) over(partition by d.endpoint) as unread
 from flysea_revista.devices d join auth.sessions s on s.id=d.sid and s.user_id=d.owner
 join auth.users u on u.id=d.owner cross join flysea_revista.editions e
 where d.enabled and e.visible and e.volume>=2 and (s.not_after is null or s.not_after>now()) and u.email_confirmed_at is not null
 and not exists(select from flysea_revista.reads r where r.owner=d.owner and r.volume=e.volume)
 and not exists(select from flysea_private.restrictions r where r.owner=d.owner)
 and (exists(select from flysea_private.administrators a where a.owner=d.owner) or exists(
 select from flysea_private.device_requests req join flysea_private.members m on m.id=req.member where m.owner=d.owner and req.session_id=d.sid and req.state='Conectado'))
 ), claimed as (
 insert into flysea_revista.deliveries(endpoint,volume)
 select x.endpoint,x.volume from eligible x left join flysea_revista.deliveries t using(endpoint,volume)
 where t.id is null or (t.code in (429,503) and t.attempts<4)
 order by x.volume,x.endpoint limit 50
 on conflict(endpoint,volume) do update set code=null,attempts=deliveries.attempts+1 where deliveries.code in (429,503) and deliveries.attempts<4
 returning id,endpoint,volume)
 select jsonb_agg(jsonb_build_object('id',c.id,'volume',c.volume,'count',x.unread,
 'target',jsonb_build_object('endpoint',x.endpoint,'keys',jsonb_build_object('p256dh',x.p256,'auth',x.secret))))
 into jobs from claimed c join eligible x using(endpoint,volume);
 if jobs is null then return '{"jobs":[]}'::jsonb; end if;
 return (select jsonb_build_object('jobs',jobs,'key',c.public_key,'jwk',v.decrypted_secret)
 from flysea_private.push_config c join vault.decrypted_secrets v on v.id=c.vault_id);
end $$;
create function public.fs_revista_result(delivery uuid,code integer) returns void language sql security definer set search_path='' as $$
 update flysea_revista.deliveries set code=$2 where id=$1 and deliveries.code is null
$$;
revoke all on function public.fs_revista_ticket,public.fs_revista_sync,public.fs_revista_result from public,anon,authenticated;
grant execute on function public.fs_revista_ticket,public.fs_revista_sync,public.fs_revista_result to service_role;
create function flysea_revista.poll() returns bigint language plpgsql security definer set search_path='' as $$
declare token uuid;
begin
 delete from flysea_revista.tickets where created<now()-interval '2 minutes';
 insert into flysea_revista.tickets default values returning id into token;
 return net.http_post(url:='https://yzdqxircvlkjpdhcjimw.supabase.co/functions/v1/flysea-revista',
 body:=jsonb_build_object('ticket',token),timeout_milliseconds:=90000);
end $$;
revoke all on function flysea_revista.poll from public,anon,authenticated;
