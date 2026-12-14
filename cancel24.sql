create function public.fs_cancel_request(proof_key text) returns boolean language plpgsql security definer set search_path='' as $$
declare cancelled uuid;
begin
 update flysea_private.device_requests set state='Revocado'
 where proof=sha256(convert_to(proof_key,'UTF8')) and state in ('Pendiente','Aprobado','En proceso')
 returning member into cancelled;
 if found then
   insert into flysea_private.events(email,event) select email,'Solicitud cancelada por el dispositivo' from flysea_private.members where id=cancelled;
   return true;
 end if;
 return false;
end $$;
revoke all on function public.fs_cancel_request(text) from public;
grant execute on function public.fs_cancel_request(text) to anon,authenticated;
