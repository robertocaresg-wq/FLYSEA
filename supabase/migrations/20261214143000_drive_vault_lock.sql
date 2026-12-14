create or replace function public.fs_drive_token(replacement text default null) returns text
language plpgsql security definer set search_path='' as $$
declare secret_id uuid;
begin
 if replacement is not null then
   if length(replacement) not between 10 and 4096 then raise invalid_parameter_value; end if;
   perform pg_catalog.pg_advisory_xact_lock(461229513431);
   select id into secret_id from vault.secrets where name='flysea_drive_refresh';
   if secret_id is null then
     perform vault.create_secret(replacement,'flysea_drive_refresh');
   else
     perform vault.update_secret(secret_id,replacement);
   end if;
   return 'ok';
 end if;
 return (select decrypted_secret from vault.decrypted_secrets where name='flysea_drive_refresh');
end $$;
revoke all on function public.fs_drive_token(text) from public,anon,authenticated;
grant execute on function public.fs_drive_token(text) to service_role;
