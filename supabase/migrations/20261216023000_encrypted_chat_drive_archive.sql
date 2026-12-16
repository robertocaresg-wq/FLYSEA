ALTER TABLE flysea_chat_private.attachments ALTER COLUMN bytes DROP NOT NULL;
ALTER TABLE flysea_chat_private.attachments ADD COLUMN archived_size integer, ADD COLUMN drive_id text, ADD COLUMN drive_hash text, ADD COLUMN cipher bytea;
ALTER TABLE flysea_chat_private.attachments ADD CONSTRAINT attachment_storage_present CHECK (
 (bytes IS NOT NULL AND drive_id IS NULL AND archived_size IS NULL) OR
 (bytes IS NULL AND cipher IS NULL AND drive_id IS NOT NULL AND drive_hash IS NOT NULL AND archived_size BETWEEN 1 AND 4194304)
);
DO $f$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM vault.secrets WHERE name='flysea_chat_drive_key_v1') THEN
 PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'flysea_chat_drive_key_v1');
 END IF;
END $f$;
CREATE FUNCTION flysea_chat_private.drive_access(mid uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid();
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) THEN RAISE insufficient_privilege; END IF;
 IF NOT EXISTS(SELECT 1 FROM flysea_chat_private.attachments a JOIN flysea_chat_private.messages m ON m.id=a.message_id WHERE a.message_id=mid AND ((m.sender=me AND flysea_chat_private.active(m.recipient)) OR (m.recipient=me AND flysea_chat_private.active(m.sender)))) THEN RAISE insufficient_privilege; END IF;
 RETURN true;
END $f$;
CREATE FUNCTION flysea_chat_private.drive_pending() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid();
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) THEN RAISE insufficient_privilege; END IF;
 RETURN coalesce((SELECT jsonb_agg(x.id) FROM (SELECT m.id FROM flysea_chat_private.attachments a JOIN flysea_chat_private.messages m ON m.id=a.message_id WHERE a.drive_id IS NULL AND ((m.sender=me AND flysea_chat_private.active(m.recipient)) OR (m.recipient=me AND flysea_chat_private.active(m.sender))) ORDER BY m.sent_at LIMIT 5)x),'[]'::jsonb);
END $f$;
CREATE FUNCTION flysea_chat_private.drive_service(mid uuid, action text, file_id text DEFAULT NULL, checksum text DEFAULT NULL, payload text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE a flysea_chat_private.attachments%ROWTYPE; secret text; encrypted bytea; raw bytea;
BEGIN
 SELECT * INTO a FROM flysea_chat_private.attachments WHERE message_id=mid FOR UPDATE;
 IF NOT FOUND THEN RAISE invalid_parameter_value; END IF;
 IF action='read' THEN
 RETURN jsonb_build_object('filename',a.filename,'mime',a.mime,'drive_id',a.drive_id,'hash',a.drive_hash,'payload',CASE WHEN a.bytes IS NULL THEN NULL ELSE encode(a.bytes,'base64') END);
 ELSIF action='stage' THEN
 IF a.drive_id IS NOT NULL THEN RETURN jsonb_build_object('archived',true); END IF;
 IF a.cipher IS NULL THEN
 SELECT decrypted_secret INTO secret FROM vault.decrypted_secrets WHERE name='flysea_chat_drive_key_v1';
 IF secret IS NULL THEN RAISE EXCEPTION 'Attachment encryption key unavailable'; END IF;
 encrypted:=extensions.pgp_sym_encrypt_bytea(a.bytes,secret,'cipher-algo=aes256,compress-algo=0');
 UPDATE flysea_chat_private.attachments SET cipher=encrypted,drive_hash=encode(extensions.digest(encrypted,'sha256'),'hex') WHERE message_id=mid RETURNING * INTO a;
 END IF;
 RETURN jsonb_build_object('cipher',encode(a.cipher,'base64'),'hash',a.drive_hash);
 ELSIF action='commit' THEN
 IF a.drive_id IS NOT NULL THEN RETURN jsonb_build_object('archived',true); END IF;
 IF file_id IS NULL OR file_id !~ '^[A-Za-z0-9_-]{10,200}$' OR checksum IS NULL OR a.drive_hash IS DISTINCT FROM checksum OR a.cipher IS NULL OR a.bytes IS NULL THEN RAISE invalid_parameter_value; END IF;
 UPDATE flysea_chat_private.attachments SET archived_size=size_bytes,drive_id=file_id,bytes=NULL,cipher=NULL WHERE message_id=mid;
 RETURN jsonb_build_object('archived',true);
 ELSIF action='decrypt' THEN
 IF a.drive_id IS NULL OR payload IS NULL OR length(payload)>5900000 THEN RAISE invalid_parameter_value; END IF;
 encrypted:=decode(payload,'base64');
 IF encode(extensions.digest(encrypted,'sha256'),'hex') IS DISTINCT FROM a.drive_hash THEN RAISE invalid_parameter_value; END IF;
 SELECT decrypted_secret INTO secret FROM vault.decrypted_secrets WHERE name='flysea_chat_drive_key_v1';
 raw:=extensions.pgp_sym_decrypt_bytea(encrypted,secret);
 IF octet_length(raw) IS DISTINCT FROM a.archived_size THEN RAISE invalid_parameter_value; END IF;
 RETURN jsonb_build_object('filename',a.filename,'mime',a.mime,'payload',encode(raw,'base64'));
 ELSE RAISE invalid_parameter_value;
 END IF;
END $f$;
CREATE FUNCTION public.fs_chat_drive_access(mid uuid) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $f$ SELECT flysea_chat_private.drive_access(mid) $f$;
CREATE FUNCTION public.fs_chat_drive_pending() RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $f$ SELECT flysea_chat_private.drive_pending() $f$;
CREATE FUNCTION public.fs_chat_drive_service(mid uuid,action text,file_id text DEFAULT NULL,checksum text DEFAULT NULL,payload text DEFAULT NULL) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $f$ SELECT flysea_chat_private.drive_service(mid,action,file_id,checksum,payload) $f$;
REVOKE ALL ON FUNCTION flysea_chat_private.drive_access(uuid),flysea_chat_private.drive_pending(),public.fs_chat_drive_access(uuid),public.fs_chat_drive_pending(),flysea_chat_private.drive_service(uuid,text,text,text,text),public.fs_chat_drive_service(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION flysea_chat_private.drive_access(uuid),flysea_chat_private.drive_pending(),public.fs_chat_drive_access(uuid),public.fs_chat_drive_pending() TO authenticated;
GRANT EXECUTE ON FUNCTION flysea_chat_private.drive_service(uuid,text,text,text,text),public.fs_chat_drive_service(uuid,text,text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION flysea_chat_private.thread(target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid();
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) OR NOT flysea_chat_private.active(target) OR target=me THEN RAISE insufficient_privilege; END IF;
 UPDATE flysea_chat_private.messages SET read_at=now() WHERE sender=target AND recipient=me AND read_at IS NULL;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.sent_at,t.id) FROM (SELECT m.id,m.sender,m.recipient,m.body,m.sent_at,m.read_at,CASE WHEN a.message_id IS NULL THEN NULL ELSE jsonb_build_object('filename',a.filename,'mime',a.mime,'size',coalesce(a.size_bytes,a.archived_size),'has_caption',a.has_caption) END AS attachment FROM flysea_chat_private.messages m LEFT JOIN flysea_chat_private.attachments a ON a.message_id=m.id WHERE (m.sender=me AND m.recipient=target) OR (m.sender=target AND m.recipient=me) ORDER BY m.sent_at DESC,m.id DESC LIMIT 100)t),'[]'::jsonb);
END $f$;