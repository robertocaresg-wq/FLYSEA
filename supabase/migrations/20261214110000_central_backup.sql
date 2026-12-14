create table flysea_private.central_backup(
 owner uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null,
 changed timestamptz not null default clock_timestamp(),
 status text not null default 'Pendiente',
 attempted timestamptz,
 verified timestamptz
);
revoke all on flysea_private.central_backup from public,anon,authenticated;
create function public.fs_backup(choice boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if flysea_private.allowed() is not true then raise insufficient_privilege; end if;
 if choice is not null then
 insert into flysea_private.central_backup(owner,enabled) values(auth.uid(),choice)
 on conflict(owner) do update set enabled=choice,changed=clock_timestamp(),status='Pendiente',attempted=null;
 end if;
 return coalesce((select to_jsonb(b) from flysea_private.central_backup b where owner=auth.uid()),jsonb_build_object('enabled',false));
end $$;
create function public.fs_backup_admin() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if flysea_private.allowed() is not true or flysea_private.is_admin() is not true then raise insufficient_privilege; end if;
 return coalesce((select jsonb_object_agg(owner,to_jsonb(b)) from flysea_private.central_backup b),'{}');
end $$;
create function public.fs_backup_report(person uuid, consent_at timestamptz, outcome text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update flysea_private.central_backup set status=outcome,attempted=now(),
 verified=case when outcome='Verificado' then now() else verified end
 where owner=person and enabled and changed=consent_at;
 return found;
end $$;
revoke all on function public.fs_backup(boolean),public.fs_backup_admin(),public.fs_backup_report(uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.fs_backup(boolean),public.fs_backup_admin() to authenticated;
grant execute on function public.fs_backup_report(uuid,timestamptz,text) to service_role;
