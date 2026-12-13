-- Only the private queue can authorize a single dispatch. No applicant data in push payloads.
create extension if not exists pg_net with schema extensions;
create table flysea_private.push_devices(
 endpoint text primary key, owner uuid not null references auth.users on delete cascade,
 updated timestamptz not null default now());
create table flysea_private.push_jobs(
 token uuid primary key, created timestamptz not null default now(), setup boolean not null);
create table flysea_private.push_config(
 singleton boolean primary key default true check(singleton), public_key text not null, vault_id uuid not null);
create table flysea_private.login_checks(
 ticket uuid primary key default gen_random_uuid(), member uuid references flysea_private.members on delete cascade,
 expires timestamptz default now()+interval '15 minutes');
alter table flysea_private.push_devices enable row level security;
alter table flysea_private.push_jobs enable row level security;
alter table flysea_private.push_config enable row level security;
alter table flysea_private.login_checks enable row level security;
revoke all on flysea_private.push_devices,flysea_private.push_jobs,flysea_private.push_config,flysea_private.login_checks from public,anon,authenticated;

create function public.fs_begin_login(mail text,nickname text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ticket_id uuid;
begin
 if public.fs_request(mail,nickname) then return jsonb_build_object('approved',true); end if;
 delete from flysea_private.login_checks where expires<now();
 insert into flysea_private.login_checks(member) select id from flysea_private.members where email=lower(trim(mail)) returning ticket into ticket_id;
 return jsonb_build_object('ticket',ticket_id);
end $$;
create function public.fs_login_ready(code uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from flysea_private.login_checks c join flysea_private.members m on m.id=c.member
 where c.ticket=code and c.expires>now() and m.state='Autorizado')
$$;
revoke all on function public.fs_begin_login(text,text),public.fs_login_ready(uuid) from public;
grant execute on function public.fs_begin_login(text,text),public.fs_login_ready(uuid) to anon,authenticated;

create function public.fs_notices(device text default null, enabled boolean default null) returns jsonb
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
 'pending',(select count(*) from flysea_private.members where state='Pendiente'));
end $$;
revoke all on function public.fs_notices(text,boolean) from public,anon;
grant execute on function public.fs_notices(text,boolean) to authenticated;

create function flysea_private.enqueue_notice(init boolean) returns void language plpgsql security definer set search_path='' as $$
declare job uuid:=gen_random_uuid();
begin
 delete from flysea_private.push_jobs where created<now()-interval '5 minutes';
 insert into flysea_private.push_jobs(token,setup) values(job,init);
 perform net.http_post(url:='https://yzdqxircvlkjpdhcjimw.supabase.co/functions/v1/flysea-notice',
 body:=jsonb_build_object('ticket',job),timeout_milliseconds:=20000);
end $$;
create function flysea_private.on_request() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state='Pendiente' and exists(select from flysea_private.push_devices) then
   perform flysea_private.enqueue_notice(false);
 end if;
 return new;
exception when others then raise warning 'FLYSEA notification queue unavailable'; return new;
end $$;
revoke all on function flysea_private.enqueue_notice(boolean),flysea_private.on_request() from public,anon,authenticated;
create trigger flysea_notice after insert on flysea_private.members for each row execute function flysea_private.on_request();

create function public.fs_dispatch(job uuid, pub text, priv text) returns jsonb language plpgsql security definer set search_path='' as $$
declare init boolean;
begin
 delete from flysea_private.push_jobs where token=job and created>now()-interval '5 minutes' returning setup into init;
 if not found then return null; end if;
 if init then
   if not exists(select from flysea_private.push_config) then
     insert into flysea_private.push_config(public_key,vault_id) values(pub,vault.create_secret(priv,'flysea_push_v1'));
   end if;
   return jsonb_build_object('setup',true);
 end if;
 return (select jsonb_build_object('key',c.public_key,'jwk',v.decrypted_secret,
 'targets',(select jsonb_agg(d.endpoint) from flysea_private.push_devices d
 join flysea_private.administrators a on a.owner=d.owner join flysea_private.members m on m.owner=a.owner
 join auth.users u on u.id=a.owner and lower(u.email)=m.email where m.state='Autorizado'))
 from flysea_private.push_config c join vault.decrypted_secrets v on v.id=c.vault_id);
end $$;
create function public.fs_expire_device(device text) returns void language sql security definer set search_path='' as $$
 delete from flysea_private.push_devices where endpoint=device
$$;
revoke all on function public.fs_dispatch(uuid,text,text),public.fs_expire_device(text) from public,anon,authenticated;
grant execute on function public.fs_dispatch(uuid,text,text),public.fs_expire_device(text) to service_role;

-- After deploying flysea-notice, initialize the signing key once as postgres:
-- select flysea_private.enqueue_notice(true) where not exists(select from flysea_private.push_config);
