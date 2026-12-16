
create schema flysea_chat_private;
revoke all on schema flysea_chat_private from public;
grant usage on schema flysea_chat_private to authenticated;
create table flysea_chat_private.enabled (
 owner uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false
);
create table flysea_chat_private.messages (
 id uuid primary key default gen_random_uuid(),
 sender uuid not null references auth.users(id) on delete cascade,
 recipient uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 2000),
 sent_at timestamptz not null default now(),
 read_at timestamptz,
 check(sender<>recipient)
);
create index on flysea_chat_private.messages(sender,recipient,sent_at);
create index on flysea_chat_private.messages(recipient,sender,sent_at);
alter table flysea_chat_private.enabled enable row level security;
alter table flysea_chat_private.messages enable row level security;
revoke all on all tables in schema flysea_chat_private from public,anon,authenticated;
create function flysea_chat_private.active(who uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from flysea_private.members m join auth.users u on u.id=m.owner and lower(u.email)=m.email where m.owner=who and m.state='Autorizado' and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and (exists(select 1 from flysea_private.administrators a where a.owner=who) or exists(select 1 from flysea_chat_private.enabled e where e.owner=who and e.enabled)))
$$;
create function flysea_chat_private.directory() returns jsonb language plpgsql security definer set search_path='' as $$
declare admin boolean; me uuid:=auth.uid(); enabled boolean; 
begin
 if me is null or not flysea_private.allowed() then raise insufficient_privilege; end if;
 admin:=flysea_private.is_admin(); enabled:=flysea_chat_private.active(me);
 return jsonb_build_object('enabled',enabled,'admin',admin,'contacts',coalesce((select jsonb_agg(jsonb_build_object('id',m.owner,'name',coalesce(p.display_name,m.name),'photo',m.photo,'enabled',flysea_chat_private.active(m.owner),'unread', (select count(*) from flysea_chat_private.messages msg where msg.sender=m.owner and msg.recipient=me and msg.read_at is null)) order by coalesce(p.display_name,m.name)) from flysea_private.members m left join flysea_private.profiles p on p.owner=m.owner where m.owner is not null and m.owner<>me and m.state='Autorizado' and (admin or (enabled and flysea_chat_private.active(m.owner)))),'[]'::jsonb));
end $$;
create function flysea_chat_private.set_enabled(target uuid, onoff boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not flysea_private.allowed() or not flysea_private.is_admin() then raise insufficient_privilege; end if;
 if target=auth.uid() or onoff is null or not exists(select 1 from flysea_private.members where owner=target and state='Autorizado') then raise invalid_parameter_value; end if;
 insert into flysea_chat_private.enabled(owner,enabled) values(target,onoff) on conflict(owner) do update set enabled=excluded.enabled;
 return onoff;
end $$;
create function flysea_chat_private.thread(target uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or not flysea_private.allowed() or not flysea_chat_private.active(me) or not flysea_chat_private.active(target) or target=me then raise insufficient_privilege; end if;
 update flysea_chat_private.messages set read_at=now() where sender=target and recipient=me and read_at is null;
 return coalesce((select jsonb_agg(to_jsonb(t) order by t.sent_at,t.id) from (select id,sender,recipient,body,sent_at,read_at from flysea_chat_private.messages where (sender=me and recipient=target) or (sender=target and recipient=me) order by sent_at desc,id desc limit 100)t),'[]'::jsonb);
end $$;
create function flysea_chat_private.send_message(target uuid, message text) returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); mid uuid;
begin
 if me is null or not flysea_private.allowed() or not flysea_chat_private.active(me) or not flysea_chat_private.active(target) or target=me then raise insufficient_privilege; end if;
 if message is null or char_length(btrim(message)) not between 1 and 2000 then raise invalid_parameter_value; end if;
 if (select count(*) from flysea_chat_private.messages where sender=me and sent_at>now()-interval '1 minute')>=30 then raise exception 'Demasiados mensajes'; end if;
 insert into flysea_chat_private.messages(sender,recipient,body) values(me,target,btrim(message)) returning id into mid;
 return mid;
end $$;
revoke execute on all functions in schema flysea_chat_private from public, anon, authenticated;
grant execute on function flysea_chat_private.directory(),flysea_chat_private.set_enabled(uuid,boolean),flysea_chat_private.thread(uuid),flysea_chat_private.send_message(uuid,text) to authenticated;
create function public.fs_chat_directory() returns jsonb language sql security invoker set search_path='' as $$select flysea_chat_private.directory()$$;
create function public.fs_chat_enable(target uuid,onoff boolean) returns boolean language sql security invoker set search_path='' as $$select flysea_chat_private.set_enabled(target,onoff)$$;
create function public.fs_chat_thread(target uuid) returns jsonb language sql security invoker set search_path='' as $$select flysea_chat_private.thread(target)$$;
create function public.fs_chat_send(target uuid,message text) returns uuid language sql security invoker set search_path='' as $$select flysea_chat_private.send_message(target,message)$$;
revoke execute on function public.fs_chat_directory(),public.fs_chat_enable(uuid,boolean),public.fs_chat_thread(uuid),public.fs_chat_send(uuid,text) from public,anon;
grant execute on function public.fs_chat_directory(),public.fs_chat_enable(uuid,boolean),public.fs_chat_thread(uuid),public.fs_chat_send(uuid,text) to authenticated;
