create function public.fs_withdraw(secret uuid) returns void language sql security definer set search_path='' as $$
 update fs31.guests set name=null,state='Eliminar' where token=sha256(uuid_send(secret))
$$;
grant execute on function public.fs_withdraw(uuid) to anon,authenticated;
create function fs31.log_state() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into fs31.audit values(now(),auth.uid(),coalesce(new.owner,old.owner),coalesce(new.state,'Activa'));
 return null;
end $$;
create trigger log_state after insert or update or delete on flysea_private.restrictions for each row execute function fs31.log_state();
