ALTER TABLE flysea_chat_private.push_devices ADD COLUMN last_test_at timestamptz;
CREATE TABLE flysea_chat_private.push_test_jobs(
 ticket uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 session_id uuid NOT NULL, endpoint text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE flysea_chat_private.push_test_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON flysea_chat_private.push_test_jobs FROM PUBLIC,anon,authenticated;
CREATE FUNCTION flysea_chat_private.unread_count(person uuid) RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
 SELECT count(*) FROM flysea_chat_private.messages m WHERE m.recipient=person AND m.read_at IS NULL AND flysea_chat_private.active(m.sender)
 AND NOT EXISTS(SELECT 1 FROM flysea_chat_private.preferences p WHERE p.owner=person AND p.peer=m.sender AND (p.muted OR p.blocked))
$f$;
REVOKE ALL ON FUNCTION flysea_chat_private.unread_count(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION flysea_chat_private.unread() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid(); enabled boolean;
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() THEN RAISE insufficient_privilege; END IF;
 enabled:=flysea_chat_private.active(me);
 RETURN jsonb_build_object('enabled',enabled,'count',CASE WHEN enabled THEN flysea_chat_private.unread_count(me) ELSE 0 END);
END $f$;
CREATE FUNCTION flysea_chat_private.test_push(device text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid(); sid uuid; t uuid;
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) THEN RAISE insufficient_privilege; END IF;
 sid:=(auth.jwt()->>'session_id')::uuid;
 UPDATE flysea_chat_private.push_devices SET last_test_at=now() WHERE endpoint=device AND owner=me AND session_id=sid AND (last_test_at IS NULL OR last_test_at<now()-interval '30 seconds');
 IF NOT FOUND THEN RAISE EXCEPTION 'Espera 30 segundos o activa las notificaciones' USING ERRCODE='22023'; END IF;
 DELETE FROM flysea_chat_private.push_test_jobs WHERE created_at<now()-interval '5 minutes';
 INSERT INTO flysea_chat_private.push_test_jobs(owner,session_id,endpoint) VALUES(me,sid,device) RETURNING ticket INTO t;
 PERFORM net.http_post(url:='https://yzdqxircvlkjpdhcjimw.supabase.co/functions/v1/flysea-chat-push',body:=jsonb_build_object('ticket',t),timeout_milliseconds:=25000);
 RETURN true;
END $f$;
CREATE FUNCTION public.fs_chat_test_push(device text) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $f$ SELECT flysea_chat_private.test_push(device) $f$;
REVOKE ALL ON FUNCTION flysea_chat_private.test_push(text),public.fs_chat_test_push(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION flysea_chat_private.test_push(text),public.fs_chat_test_push(text) TO authenticated;

CREATE OR REPLACE FUNCTION flysea_chat_private.dispatch_push(job uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE mid uuid; m flysea_chat_private.messages;
BEGIN
 DELETE FROM flysea_chat_private.push_jobs WHERE ticket=job AND created_at>now()-interval '5 minutes' RETURNING message_id INTO mid;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO m FROM flysea_chat_private.messages WHERE id=mid AND read_at IS NULL;
 IF NOT FOUND OR NOT flysea_chat_private.active(m.recipient) OR NOT flysea_chat_private.active(m.sender) OR EXISTS(SELECT 1 FROM flysea_chat_private.preferences p WHERE p.owner=m.recipient AND p.peer=m.sender AND (p.muted OR p.blocked)) THEN RETURN NULL; END IF;
 RETURN (SELECT jsonb_build_object('public_key',c.public_key,'jwk',v.decrypted_secret,'count',flysea_chat_private.unread_count(m.recipient),'event_id',m.id,'targets',coalesce((SELECT jsonb_agg(jsonb_build_object('endpoint',d.endpoint,'keys',jsonb_build_object('p256dh',d.p256dh,'auth',d.auth_key))) FROM flysea_chat_private.push_devices d JOIN auth.sessions s ON s.id=d.session_id AND s.user_id=d.owner JOIN auth.users u ON u.id=d.owner WHERE d.owner=m.recipient AND (s.not_after IS NULL OR s.not_after>now()) AND u.email_confirmed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM flysea_private.restrictions r WHERE r.owner=d.owner) AND (EXISTS(SELECT 1 FROM flysea_private.administrators a WHERE a.owner=d.owner) OR EXISTS(SELECT 1 FROM flysea_private.device_requests req JOIN flysea_private.members mem ON mem.id=req.member WHERE mem.owner=d.owner AND req.session_id=d.session_id AND req.state='Conectado'))),'[]'::jsonb)) FROM flysea_private.push_config c JOIN vault.decrypted_secrets v ON v.id=c.vault_id);
END $f$;
CREATE FUNCTION flysea_chat_private.dispatch_test(job uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE t flysea_chat_private.push_test_jobs;
BEGIN
 DELETE FROM flysea_chat_private.push_test_jobs WHERE ticket=job AND created_at>now()-interval '5 minutes' RETURNING * INTO t;
 IF NOT FOUND OR NOT flysea_chat_private.active(t.owner) THEN RETURN NULL; END IF;
 RETURN (SELECT jsonb_build_object('public_key',c.public_key,'jwk',v.decrypted_secret,'count',flysea_chat_private.unread_count(t.owner),'event_id',job,'test',true,'targets',coalesce((SELECT jsonb_agg(jsonb_build_object('endpoint',d.endpoint,'keys',jsonb_build_object('p256dh',d.p256dh,'auth',d.auth_key))) FROM flysea_chat_private.push_devices d JOIN auth.sessions s ON s.id=d.session_id AND s.user_id=d.owner JOIN auth.users u ON u.id=d.owner WHERE d.owner=t.owner AND d.session_id=t.session_id AND d.endpoint=t.endpoint AND (s.not_after IS NULL OR s.not_after>now()) AND u.email_confirmed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM flysea_private.restrictions r WHERE r.owner=d.owner) AND (EXISTS(SELECT 1 FROM flysea_private.administrators a WHERE a.owner=d.owner) OR EXISTS(SELECT 1 FROM flysea_private.device_requests req JOIN flysea_private.members mem ON mem.id=req.member WHERE mem.owner=d.owner AND req.session_id=d.session_id AND req.state='Conectado'))),'[]'::jsonb)) FROM flysea_private.push_config c JOIN vault.decrypted_secrets v ON v.id=c.vault_id);
END $f$;
CREATE FUNCTION public.fs_chat_dispatch_test(job uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $f$ SELECT flysea_chat_private.dispatch_test(job) $f$;
REVOKE ALL ON FUNCTION flysea_chat_private.dispatch_test(uuid),public.fs_chat_dispatch_test(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION flysea_chat_private.dispatch_test(uuid),public.fs_chat_dispatch_test(uuid) TO service_role;