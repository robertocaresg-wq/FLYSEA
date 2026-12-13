create or replace function public.fs_manage(person uuid default null, desired text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare m flysea_private.members;
begin
 if not flysea_private.is_admin() or not flysea_private.allowed() then
 insert into flysea_private.events(email,event) select email,'Administración denegada' from auth.users where id=auth.uid();
 return null;
 end if;
 if person is not null then
 select * into strict m from flysea_private.members where id=person for update;
 if m.owner=auth.uid() or desired='Pendiente' then raise insufficient_privilege; end if;
 update flysea_private.members set state=desired,drive_until=null where id=person;
 if desired<>'Autorizado' then
 delete from auth.sessions where user_id in (select id from auth.users where id=m.owner or lower(email)=m.email);
 end if;
 insert into flysea_private.events(email,event) values(m.email,m.state||' → '||desired);
 end if;
 return jsonb_build_object('users',(select jsonb_agg(row_to_json(t)) from (
 select member_row.id,member_row.owner,member_row.email,coalesce(p.display_name,member_row.name) name,member_row.registered,member_row.state,member_row.seen,member_row.visits,member_row.photo,
 coalesce(member_row.drive_until>now(),false) drive,coalesce(member_row.seen>now()-interval '90 seconds',false) online
 from flysea_private.members member_row left join flysea_private.profiles p using(owner) order by member_row.state='Pendiente' desc,member_row.registered desc)t),
 'events',(select coalesce(jsonb_agg(t),'[]'::jsonb) from (select * from flysea_private.events order by at desc limit 150)t));
end $$;
