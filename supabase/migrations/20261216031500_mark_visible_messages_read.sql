CREATE OR REPLACE FUNCTION flysea_chat_private.thread(target uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE me uuid:=auth.uid();
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) OR NOT flysea_chat_private.active(target) OR target=me THEN RAISE insufficient_privilege; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.sent_at,t.id) FROM (SELECT m.id,m.sender,m.recipient,m.body,m.sent_at,m.read_at,CASE WHEN a.message_id IS NULL THEN NULL ELSE jsonb_build_object('filename',a.filename,'mime',a.mime,'size',coalesce(a.size_bytes,a.archived_size),'has_caption',a.has_caption) END AS attachment FROM flysea_chat_private.messages m LEFT JOIN flysea_chat_private.attachments a ON a.message_id=m.id WHERE (m.sender=me AND m.recipient=target) OR (m.sender=target AND m.recipient=me) ORDER BY m.sent_at DESC,m.id DESC LIMIT 100)t),'[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION flysea_chat_private.mark_read(target uuid, visible_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE me uuid:=auth.uid(); changed integer;
BEGIN
 IF me IS NULL OR target IS NULL OR target=me OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) OR NOT flysea_chat_private.active(target) THEN RAISE insufficient_privilege; END IF;
 IF visible_ids IS NULL OR cardinality(visible_ids)>100 THEN RAISE invalid_parameter_value; END IF;
 UPDATE flysea_chat_private.messages SET read_at=now() WHERE sender=target AND recipient=me AND read_at IS NULL AND id=ANY(visible_ids);
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed;
END $function$;

CREATE OR REPLACE FUNCTION flysea_chat_private.mark_all_read(target uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE me uuid:=auth.uid(); changed integer;
BEGIN
 IF me IS NULL OR target IS NULL OR target=me OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) OR NOT flysea_chat_private.active(target) THEN RAISE insufficient_privilege; END IF;
 UPDATE flysea_chat_private.messages SET read_at=now() WHERE sender=target AND recipient=me AND read_at IS NULL;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed;
END $function$;

CREATE OR REPLACE FUNCTION public.fs_chat_mark_read(target uuid, visible_ids uuid[])
 RETURNS integer
 LANGUAGE sql
 SET search_path TO ''
AS $function$ SELECT flysea_chat_private.mark_read(target,visible_ids) $function$;

CREATE OR REPLACE FUNCTION public.fs_chat_mark_all_read(target uuid)
 RETURNS integer
 LANGUAGE sql
 SET search_path TO ''
AS $function$ SELECT flysea_chat_private.mark_all_read(target) $function$;

REVOKE ALL ON FUNCTION flysea_chat_private.mark_read(uuid,uuid[]),flysea_chat_private.mark_all_read(uuid),public.fs_chat_mark_read(uuid,uuid[]),public.fs_chat_mark_all_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION flysea_chat_private.mark_read(uuid,uuid[]),flysea_chat_private.mark_all_read(uuid),public.fs_chat_mark_read(uuid,uuid[]),public.fs_chat_mark_all_read(uuid) TO authenticated;
