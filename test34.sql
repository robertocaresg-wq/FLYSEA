begin;
do $$
declare adm uuid; test_user uuid:=gen_random_uuid(); aid uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); person uuid;
begin
select owner into strict adm from flysea_private.members where email='roberto.caresg@gmail.com';
insert into auth.users(id,email,email_confirmed_at) values(test_user,'qa34@example.invalid',now());
insert into auth.sessions(id,user_id) values(aid,adm),(sid,test_user);
perform set_config('request.jwt.claims',json_build_object('sub',test_user,'session_id',sid)::text,true);
assert not public.fs_request('qa34@example.invalid','QA');
assert public.fs_access() is null and not flysea_private.allowed();
assert public.fs_manage() is null;
select id into strict person from flysea_private.members where owner is null and email='qa34@example.invalid';
perform set_config('request.jwt.claims',json_build_object('sub',adm,'session_id',aid)::text,true);
assert public.fs_access(panel=>true) is not null;
assert public.fs_manage(person,'Autorizado') is not null;
perform set_config('request.jwt.claims',json_build_object('sub',test_user,'session_id',sid)::text,true);
assert public.fs_access() is not null; assert flysea_private.allowed();
assert public.fs_access(panel=>true) is null;
assert public.flysea_profile()->>'name'='QA';
perform set_config('request.jwt.claims',json_build_object('sub',adm,'session_id',aid)::text,true);
perform public.fs_manage(person,'Bloqueado');
assert not exists(select from auth.sessions where id=sid);
perform public.fs_manage(person,'Autorizado');
perform set_config('request.jwt.claims',json_build_object('sub',test_user,'session_id',sid)::text,true);
assert not flysea_private.allowed();
end $$;
select 'ok' result;
rollback;
