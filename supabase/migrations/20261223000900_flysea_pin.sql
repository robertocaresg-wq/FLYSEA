begin;
create schema flysea_pin_private;
revoke all on schema flysea_pin_private from public,anon,authenticated;
create table flysea_pin_private.guard (
 singleton boolean primary key default true check(singleton),
 secret bytea not null default extensions.gen_random_bytes(32),
 tries int not null default 0, blocked_until timestamptz, ticket uuid
);
alter table flysea_pin_private.guard enable row level security;
revoke all on flysea_pin_private.guard from public,anon,authenticated;
insert into flysea_pin_private.guard default values;
create function public.fs_pin_gate(action text, receipt uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g flysea_pin_private.guard%rowtype;
begin
 select * into strict g from flysea_pin_private.guard for update;
 if action='finish' then
   update flysea_pin_private.guard set tries=0,blocked_until=null,ticket=null where ticket=receipt;
   return '{}'::jsonb;
 end if;
 if action not in ('enter','setup') or action is null then raise exception 'invalid action'; end if;
 if action='enter' and g.blocked_until>now() then return '{"blocked":true}'::jsonb; end if;
 if g.blocked_until<=now() then g.tries=0; end if;
 g.ticket=gen_random_uuid();
 if action='enter' then g.tries=g.tries+1; end if;
 update flysea_pin_private.guard set ticket=g.ticket,tries=g.tries,blocked_until=case when g.tries>=5 then now()+interval '1 hour' end where singleton;
 return jsonb_build_object('key',encode(g.secret,'hex'),'ticket',g.ticket,'last',g.tries>=5);
end $$;
revoke all on function public.fs_pin_gate(text,uuid) from public,anon,authenticated;
grant execute on function public.fs_pin_gate(text,uuid) to service_role;
commit;