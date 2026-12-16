
create table flysea_chat_private.push_devices (
 endpoint text primary key,
 owner uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null,
 p256dh text not null,
 auth_key text not null,
 updated_at timestamptz not null default now()
);
create index on flysea_chat_private.push_devices(owner);
create table flysea_chat_private.push_jobs (
 ticket uuid primary key default gen_random_uuid(),
 message_id uuid not null references flysea_chat_private.messages(id) on delete cascade,
 created_at timestamptz default now() not null
);
alter table flysea_chat_private.push_devices enable row level security;
alter table flysea_chat_private.push_jobs enable row level security;
revoke all on flysea_chat_private.push_devices,flysea_chat_private.push_jobs from public,anon,authenticated;
create function flysea_chat_private.push_settings(device text default null, p256 text default null, secret text default null, onoff boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); sid uuid; allowed_chat boolean;
begin
 if me is null or not flysea_private.allowed() then raise insufficient_privilege; end if;
 sid:=(auth.jwt()->>'session_id')::uuid;
 allowed_chat:=flysea_chat_private.active(me);
 if onoff is true then
  if not allowed_chat then raise insufficient_privilege; end if;
  if device is null or length(device)>2048 or device !~ '^https://(fcm[.]googleapis[.]com|web[.]push[.]apple[.]com|updates[.]push[.]services[.]mozilla[.]com)/[a-zA-Z0-9_:/=.%?&+-]+$'
  or p256 is null or p256 !~ '^[A-Za-z0-9_-]{87}$' or secret is null or secret !~ '^[A-Za-z0-9_-]{22}$' then raise invalid_parameter_value; end if;
  insert into flysea_chat_private.push_devices(endpoint,owner,session_id,p256dh,auth_key) values(device,me,sid,p256,secret)
  on conflict(endpoint) do update set owner=excluded.owner,session_id=excluded.session_id,p256dh=excluded.p256dh,auth_key=excluded.auth_key,updated_at=now();
 elsif onoff is false then
  delete from flysea_chat_private.push_devices where endpoint=device and owner=me and session_id=sid;
 end if;
 return jsonb_build_object('enabled',allowed_chat,'key',(select public_key from flysea_private.push_config),'subscribed',exists(select 1 from flysea_chat_private.push_devices d where d.endpoint=device and d.owner=me and d.session_id=sid));
end $$;
revoke execute on function flysea_chat_private.push_settings(text,text,text,boolean) from public,anon,authenticated;
grant execute on function flysea_chat_private.push_settings(text,text,text,boolean) to authenticated;
create function public.fs_chat_push(device text default null,p256 text default null,secret text default null,onoff boolean default null) returns jsonb language sql security invoker set search_path='' as $$select flysea_chat_private.push_settings(device,p256,secret,onoff)$$;
revoke execute on function public.fs_chat_push(text,text,text,boolean) from public,anon;
grant execute on function public.fs_chat_push(text,text,text,boolean) to authenticated;
create function flysea_chat_private.queue_push() returns trigger language plpgsql security definer set search_path='' as $$
declare t uuid;
begin
 if exists(select 1 from flysea_chat_private.push_devices where owner=new.recipient) then
  delete from flysea_chat_private.push_jobs where created_at<now()-interval '5 minutes';
  insert into flysea_chat_private.push_jobs(message_id) values(new.id) returning ticket into t;
  perform net.http_post(url:='https://yzdqxircvlkjpdhcjimw.supabase.co/functions/v1/flysea-chat-push',body:=jsonb_build_object('ticket',t),timeout_milliseconds:=20000);
 end if;
 return new;
exception when others then return new;
end $$;
revoke execute on function flysea_chat_private.queue_push() from public,anon,authenticated;
create trigger fs_chat_push_after_message after insert on flysea_chat_private.messages for each row execute function flysea_chat_private.queue_push();
create function flysea_chat_private.dispatch_push(job uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare mid uuid; m flysea_chat_private.messages;
begin
 delete from flysea_chat_private.push_jobs where ticket=job and created_at>now()-interval '5 minutes' returning message_id into mid;
 if not found then return null; end if;
 select * into m from flysea_chat_private.messages where id=mid and read_at is null;
 if not found or not flysea_chat_private.active(m.recipient) or not flysea_chat_private.active(m.sender) then return null; end if;
 return (select jsonb_build_object('public_key',c.public_key,'jwk',v.decrypted_secret,'targets',coalesce((select jsonb_agg(jsonb_build_object('endpoint',d.endpoint,'keys',jsonb_build_object('p256dh',d.p256dh,'auth',d.auth_key))) from flysea_chat_private.push_devices d join auth.sessions s on s.id=d.session_id and s.user_id=d.owner join auth.users u on u.id=d.owner where d.owner=m.recipient and (s.not_after is null or s.not_after>now()) and u.email_confirmed_at is not null and not exists(select 1 from flysea_private.restrictions r where r.owner=d.owner) and (exists(select 1 from flysea_private.administrators a where a.owner=d.owner) or exists(select 1 from flysea_private.device_requests req join flysea_private.members mem on mem.id=req.member where mem.owner=d.owner and req.session_id=d.session_id and req.state='Conectado'))),'[]'::jsonb)) from flysea_private.push_config c join vault.decrypted_secrets v on v.id=c.vault_id);
end $$;
create function flysea_chat_private.expire_push(device text) returns void language sql security definer set search_path='' as $$delete from flysea_chat_private.push_devices where endpoint=device$$;
revoke execute on function flysea_chat_private.dispatch_push(uuid),flysea_chat_private.expire_push(text) from public,anon,authenticated;
grant usage on schema flysea_chat_private to service_role;
grant execute on function flysea_chat_private.dispatch_push(uuid),flysea_chat_private.expire_push(text) to service_role;
create function public.fs_chat_dispatch(job uuid) returns jsonb language sql security invoker set search_path='' as $$select flysea_chat_private.dispatch_push(job)$$;
create function public.fs_chat_expire_push(device text) returns void language sql security invoker set search_path='' as $$select flysea_chat_private.expire_push(device)$$;
revoke execute on function public.fs_chat_dispatch(uuid),public.fs_chat_expire_push(text) from public,anon,authenticated;
grant execute on function public.fs_chat_dispatch(uuid),public.fs_chat_expire_push(text) to service_role;


create function flysea_chat_private.unread() returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); enabled boolean;
begin
 if me is null or not flysea_private.allowed() then raise insufficient_privilege;end if;
 enabled:=flysea_chat_private.active(me);
 return jsonb_build_object('enabled',enabled,'count',case when enabled then (select count(*) from flysea_chat_private.messages where recipient=me and read_at is null and flysea_chat_private.active(sender)) else 0 end);
end $$;
revoke execute on function flysea_chat_private.unread() from public,anon,authenticated;
grant execute on function flysea_chat_private.unread() to authenticated;
create function public.fs_chat_unread() returns jsonb language sql security invoker set search_path='' as $$select flysea_chat_private.unread()$$;
revoke execute on function public.fs_chat_unread() from public,anon;
grant execute on function public.fs_chat_unread() to authenticated;