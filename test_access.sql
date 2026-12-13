begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
begin
 insert into flysea_private.reservation values('admin@example.invalid');
 insert into auth.users(id,email) values(a,'admin@example.invalid'),(b,'user@example.invalid');
 assert not exists(select from flysea_private.administrators where owner=a);
 update auth.users set email_confirmed_at=now() where id in(a,b);
 insert into auth.sessions(id,user_id) values(s,a);
 perform set_config('request.jwt.claims',json_build_object('sub',a,'session_id',s)::text,true);
 assert flysea_private.is_admin();
 assert (public.flysea_directory()->>'total')::bigint=public.flysea_count();
 begin perform public.flysea_state(a,'Bloqueada'); raise exception 'self'; exception when insufficient_privilege then null; end;
 perform public.flysea_state(b,'Bloqueada');
 perform public.flysea_state(b,'Activa');
 assert (select banned_until is null from auth.users where id=b);
 perform public.flysea_state(b,'Desactivada');
 perform set_config('request.jwt.claims',json_build_object('sub',b)::text,true);
 assert not flysea_private.allowed();
 begin perform public.flysea_directory(); raise exception 'directory'; exception when insufficient_privilege then null; end;
 begin perform public.flysea_state(b,'Activa'); raise exception 'state'; exception when insufficient_privilege then null; end;
 assert not has_function_privilege('anon','public.flysea_directory(integer)','execute');
end $$;
rollback;
