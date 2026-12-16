CREATE OR REPLACE FUNCTION flysea_chat_private.directory()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare admin boolean; me uuid:=auth.uid(); enabled boolean;
begin
 if me is null or not flysea_private.allowed() then raise insufficient_privilege; end if;
 admin:=flysea_private.is_admin(); enabled:=flysea_chat_private.active(me);
 return jsonb_build_object('enabled',enabled,'admin',admin,'contacts',coalesce((
 select jsonb_agg(jsonb_build_object('id',m.owner,'name',coalesce(p.display_name,m.name),'photo',m.photo,'enabled',flysea_chat_private.active(m.owner),'unread',
 (select count(*) from flysea_chat_private.messages msg where enabled and flysea_chat_private.active(m.owner) and msg.sender=m.owner and msg.recipient=me and msg.read_at is null),
 'last_body',recent.body,'last_at',recent.sent_at,'last_sender',recent.sender,'last_read',recent.read_at)
 order by recent.sent_at desc nulls last,coalesce(p.display_name,m.name))
 from flysea_private.members m left join flysea_private.profiles p on p.owner=m.owner
 left join lateral (
 select left(msg.body,120) as body,msg.sent_at,msg.sender,msg.read_at
 from flysea_chat_private.messages msg
 where enabled and flysea_chat_private.active(m.owner)
 and ((msg.sender=me and msg.recipient=m.owner) or (msg.sender=m.owner and msg.recipient=me))
 order by msg.sent_at desc,msg.id desc limit 1
 ) recent on true
 where m.owner is not null and m.owner<>me and m.state='Autorizado' and (admin or (enabled and flysea_chat_private.active(m.owner)))),'[]'::jsonb));
end $function$;