CREATE TABLE flysea_chat_private.preferences (
 owner uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 peer uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 muted boolean NOT NULL DEFAULT false,
 blocked boolean NOT NULL DEFAULT false,
 PRIMARY KEY(owner,peer),CHECK(owner<>peer)
);
ALTER TABLE flysea_chat_private.preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON flysea_chat_private.preferences FROM PUBLIC,anon,authenticated;

CREATE FUNCTION flysea_chat_private.set_preference(target uuid, preference text, onoff boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid(); p flysea_chat_private.preferences%ROWTYPE;
BEGIN
 IF me IS NULL OR target IS NULL OR target=me OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) OR NOT flysea_chat_private.active(target) THEN RAISE insufficient_privilege; END IF;
 IF preference IS NULL OR preference NOT IN ('mute','block') OR onoff IS NULL THEN RAISE invalid_parameter_value; END IF;
 INSERT INTO flysea_chat_private.preferences(owner,peer,muted,blocked) VALUES(me,target,preference='mute' AND onoff,preference='block' AND onoff)
 ON CONFLICT(owner,peer) DO UPDATE SET muted=CASE WHEN preference='mute' THEN onoff ELSE flysea_chat_private.preferences.muted END,blocked=CASE WHEN preference='block' THEN onoff ELSE flysea_chat_private.preferences.blocked END RETURNING * INTO p;
 RETURN jsonb_build_object('muted',p.muted,'blocked',p.blocked,'can_send',NOT p.blocked AND NOT EXISTS(SELECT 1 FROM flysea_chat_private.preferences WHERE owner=target AND peer=me AND blocked));
END $f$;
CREATE FUNCTION public.fs_chat_preference(target uuid,preference text,onoff boolean) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $f$ SELECT flysea_chat_private.set_preference(target,preference,onoff) $f$;
REVOKE ALL ON FUNCTION flysea_chat_private.set_preference(uuid,text,boolean),public.fs_chat_preference(uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION flysea_chat_private.set_preference(uuid,text,boolean),public.fs_chat_preference(uuid,text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION flysea_chat_private.send_message(target uuid,message text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid(); mid uuid;
BEGIN
 IF me IS NULL OR target IS NULL OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) OR NOT flysea_chat_private.active(target) OR target=me THEN RAISE insufficient_privilege; END IF;
 IF EXISTS(SELECT 1 FROM flysea_chat_private.preferences p WHERE p.blocked AND ((p.owner=me AND p.peer=target) OR (p.owner=target AND p.peer=me))) THEN RAISE insufficient_privilege; END IF;
 IF message IS NULL OR char_length(btrim(message)) NOT BETWEEN 1 AND 2000 THEN RAISE invalid_parameter_value; END IF;
 IF (SELECT count(*) FROM flysea_chat_private.messages WHERE sender=me AND sent_at>now()-interval '1 minute')>=30 THEN RAISE EXCEPTION 'Demasiados mensajes'; END IF;
 INSERT INTO flysea_chat_private.messages(sender,recipient,body) VALUES(me,target,btrim(message)) RETURNING id INTO mid;
 RETURN mid;
END $f$;

CREATE OR REPLACE FUNCTION flysea_chat_private.directory() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE admin boolean; me uuid:=auth.uid(); enabled boolean;
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() THEN RAISE insufficient_privilege; END IF;
 admin:=flysea_private.is_admin(); enabled:=flysea_chat_private.active(me);
 RETURN jsonb_build_object('enabled',enabled,'admin',admin,'contacts',coalesce((
 SELECT jsonb_agg(jsonb_build_object('id',m.owner,'name',coalesce(p.display_name,m.name),'photo',m.photo,'enabled',flysea_chat_private.active(m.owner),
 'muted',coalesce(pref.muted,false),'blocked',coalesce(pref.blocked,false),'can_send',enabled AND flysea_chat_private.active(m.owner) AND NOT coalesce(pref.blocked,false) AND NOT EXISTS(SELECT 1 FROM flysea_chat_private.preferences x WHERE x.owner=m.owner AND x.peer=me AND x.blocked),
 'unread',(SELECT count(*) FROM flysea_chat_private.messages msg WHERE enabled AND flysea_chat_private.active(m.owner) AND msg.sender=m.owner AND msg.recipient=me AND msg.read_at IS NULL),
 'last_body',recent.body,'last_at',recent.sent_at,'last_sender',recent.sender,'last_read',recent.read_at)
 ORDER BY recent.sent_at DESC NULLS LAST,coalesce(p.display_name,m.name))
 FROM flysea_private.members m LEFT JOIN flysea_private.profiles p ON p.owner=m.owner
 LEFT JOIN flysea_chat_private.preferences pref ON pref.owner=me AND pref.peer=m.owner
 LEFT JOIN LATERAL (
 SELECT left(msg.body,120) AS body,msg.sent_at,msg.sender,msg.read_at FROM flysea_chat_private.messages msg
 WHERE enabled AND flysea_chat_private.active(m.owner) AND ((msg.sender=me AND msg.recipient=m.owner) OR (msg.sender=m.owner AND msg.recipient=me))
 ORDER BY msg.sent_at DESC,msg.id DESC LIMIT 1) recent ON true
 WHERE m.owner IS NOT NULL AND m.owner<>me AND m.state='Autorizado' AND (admin OR (enabled AND flysea_chat_private.active(m.owner)))),'[]'::jsonb));
END $f$;

CREATE OR REPLACE FUNCTION flysea_chat_private.unread() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid(); enabled boolean;
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() THEN RAISE insufficient_privilege; END IF;
 enabled:=flysea_chat_private.active(me);
 RETURN jsonb_build_object('enabled',enabled,'count',CASE WHEN enabled THEN
 (SELECT count(*) FROM flysea_chat_private.messages m WHERE m.recipient=me AND m.read_at IS NULL AND flysea_chat_private.active(m.sender)
 AND NOT EXISTS(SELECT 1 FROM flysea_chat_private.preferences p WHERE p.owner=me AND p.peer=m.sender AND (p.muted OR p.blocked))) ELSE 0 END);
END $f$;

CREATE OR REPLACE FUNCTION flysea_chat_private.queue_push() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE t uuid;
BEGIN
 IF EXISTS(SELECT 1 FROM flysea_chat_private.push_devices WHERE owner=new.recipient) AND NOT EXISTS(SELECT 1 FROM flysea_chat_private.preferences p WHERE p.owner=new.recipient AND p.peer=new.sender AND (p.muted OR p.blocked)) THEN
 DELETE FROM flysea_chat_private.push_jobs WHERE created_at<now()-interval '5 minutes';
 INSERT INTO flysea_chat_private.push_jobs(message_id) VALUES(new.id) RETURNING ticket INTO t;
 PERFORM net.http_post(url:='https://yzdqxircvlkjpdhcjimw.supabase.co/functions/v1/flysea-chat-push',body:=jsonb_build_object('ticket',t),timeout_milliseconds:=20000);
 END IF;
 RETURN new;
EXCEPTION WHEN others THEN RETURN new;
END $f$;

CREATE OR REPLACE FUNCTION flysea_chat_private.dispatch_push(job uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE mid uuid; m flysea_chat_private.messages;
BEGIN
 DELETE FROM flysea_chat_private.push_jobs WHERE ticket=job AND created_at>now()-interval '5 minutes' RETURNING message_id INTO mid;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO m FROM flysea_chat_private.messages WHERE id=mid AND read_at IS NULL;
 IF NOT FOUND OR NOT flysea_chat_private.active(m.recipient) OR NOT flysea_chat_private.active(m.sender) OR EXISTS(SELECT 1 FROM flysea_chat_private.preferences p WHERE p.owner=m.recipient AND p.peer=m.sender AND (p.muted OR p.blocked)) THEN RETURN NULL; END IF;
 RETURN (SELECT jsonb_build_object('public_key',c.public_key,'jwk',v.decrypted_secret,'targets',coalesce((SELECT jsonb_agg(jsonb_build_object('endpoint',d.endpoint,'keys',jsonb_build_object('p256dh',d.p256dh,'auth',d.auth_key))) FROM flysea_chat_private.push_devices d JOIN auth.sessions s ON s.id=d.session_id AND s.user_id=d.owner JOIN auth.users u ON u.id=d.owner WHERE d.owner=m.recipient AND (s.not_after IS NULL OR s.not_after>now()) AND u.email_confirmed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM flysea_private.restrictions r WHERE r.owner=d.owner) AND (EXISTS(SELECT 1 FROM flysea_private.administrators a WHERE a.owner=d.owner) OR EXISTS(SELECT 1 FROM flysea_private.device_requests req JOIN flysea_private.members mem ON mem.id=req.member WHERE mem.owner=d.owner AND req.session_id=d.session_id AND req.state='Conectado'))),'[]'::jsonb)) FROM flysea_private.push_config c JOIN vault.decrypted_secrets v ON v.id=c.vault_id);
END $f$;
CREATE OR REPLACE FUNCTION flysea_chat_private.directory() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE admin boolean; me uuid:=auth.uid(); enabled boolean;
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() THEN RAISE insufficient_privilege; END IF;
 admin:=flysea_private.is_admin(); enabled:=flysea_chat_private.active(me);
 RETURN jsonb_build_object('enabled',enabled,'admin',admin,'contacts',coalesce((
 SELECT jsonb_agg(jsonb_build_object('id',m.owner,'name',coalesce(p.display_name,m.name),'photo',m.photo,'enabled',flysea_chat_private.active(m.owner),'contact_admin',EXISTS(SELECT 1 FROM flysea_private.administrators a WHERE a.owner=m.owner),
 'muted',coalesce(pref.muted,false),'blocked',coalesce(pref.blocked,false),'can_send',enabled AND flysea_chat_private.active(m.owner) AND NOT coalesce(pref.blocked,false) AND NOT EXISTS(SELECT 1 FROM flysea_chat_private.preferences x WHERE x.owner=m.owner AND x.peer=me AND x.blocked),
 'unread',(SELECT count(*) FROM flysea_chat_private.messages msg WHERE enabled AND flysea_chat_private.active(m.owner) AND msg.sender=m.owner AND msg.recipient=me AND msg.read_at IS NULL),
 'last_body',recent.body,'last_at',recent.sent_at,'last_sender',recent.sender,'last_read',recent.read_at)
 ORDER BY recent.sent_at DESC NULLS LAST,coalesce(p.display_name,m.name))
 FROM flysea_private.members m LEFT JOIN flysea_private.profiles p ON p.owner=m.owner
 LEFT JOIN flysea_chat_private.preferences pref ON pref.owner=me AND pref.peer=m.owner
 LEFT JOIN LATERAL (
 SELECT left(msg.body,120) AS body,msg.sent_at,msg.sender,msg.read_at FROM flysea_chat_private.messages msg
 WHERE enabled AND flysea_chat_private.active(m.owner) AND ((msg.sender=me AND msg.recipient=m.owner) OR (msg.sender=m.owner AND msg.recipient=me))
 ORDER BY msg.sent_at DESC,msg.id DESC LIMIT 1) recent ON true
 WHERE m.owner IS NOT NULL AND m.owner<>me AND m.state='Autorizado' AND (admin OR (enabled AND flysea_chat_private.active(m.owner)))),'[]'::jsonb));
END $f$;

CREATE OR REPLACE FUNCTION flysea_chat_private.set_enabled(target uuid,onoff boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
BEGIN
 IF auth.uid() IS NULL OR NOT flysea_private.allowed() OR NOT flysea_private.is_admin() THEN RAISE insufficient_privilege; END IF;
 IF target=auth.uid() OR onoff IS NULL OR NOT EXISTS(SELECT 1 FROM flysea_private.members WHERE owner=target AND state='Autorizado') OR EXISTS(SELECT 1 FROM flysea_private.administrators WHERE owner=target) THEN RAISE invalid_parameter_value; END IF;
 INSERT INTO flysea_chat_private.enabled(owner,enabled) VALUES(target,onoff) ON CONFLICT(owner) DO UPDATE SET enabled=excluded.enabled;
 RETURN onoff;
END $f$;