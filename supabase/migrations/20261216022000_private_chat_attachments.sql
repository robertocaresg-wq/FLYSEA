CREATE TABLE flysea_chat_private.attachments (
 message_id uuid PRIMARY KEY REFERENCES flysea_chat_private.messages(id) ON DELETE CASCADE,
 filename text NOT NULL CHECK (char_length(filename) BETWEEN 1 AND 150),
 mime text NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp','application/pdf','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')),
 bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 4194304),
 size_bytes integer GENERATED ALWAYS AS (octet_length(bytes)) STORED,
 has_caption boolean NOT NULL DEFAULT false
);
ALTER TABLE flysea_chat_private.attachments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON flysea_chat_private.attachments FROM PUBLIC, anon, authenticated;

CREATE FUNCTION flysea_chat_private.send_attachment(target uuid, caption text, filename text, mime text, payload text) RETURNS uuid
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid(); mid uuid; raw bytea; safe_name text; kind text;
BEGIN
 IF me IS NULL OR target IS NULL OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) OR NOT flysea_chat_private.active(target) OR target=me THEN RAISE insufficient_privilege; END IF;
 IF payload IS NULL OR char_length(payload)>5592408 OR filename IS NULL OR char_length(filename) NOT BETWEEN 1 AND 150 OR mime IS NULL OR mime NOT IN ('image/jpeg','image/png','image/webp','application/pdf','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') OR char_length(coalesce(caption,''))>2000 THEN RAISE invalid_parameter_value; END IF;
 raw:=decode(payload,'base64');
 IF octet_length(raw) NOT BETWEEN 1 AND 4194304 THEN RAISE invalid_parameter_value; END IF;
 IF (mime='image/jpeg' AND substring(raw from 1 for 3)<>decode('ffd8ff','hex')) OR
 (mime='image/png' AND substring(raw from 1 for 8)<>decode('89504e470d0a1a0a','hex')) OR
 (mime='image/webp' AND (substring(raw from 1 for 4)<>convert_to('RIFF','UTF8') OR substring(raw from 9 for 4)<>convert_to('WEBP','UTF8'))) OR
 (mime='application/pdf' AND substring(raw from 1 for 5)<>convert_to('%PDF-','UTF8')) THEN RAISE invalid_parameter_value; END IF;
 safe_name:=left(regexp_replace(filename,'[[:cntrl:]/\\\\]','_','g'),150);
 IF btrim(safe_name)='' THEN RAISE invalid_parameter_value; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(me::text,931));
 IF (SELECT coalesce(sum(a.size_bytes),0) FROM flysea_chat_private.attachments a JOIN flysea_chat_private.messages m ON m.id=a.message_id WHERE m.sender=me) + octet_length(raw)>52428800 THEN RAISE EXCEPTION 'Cuota de adjuntos alcanzada' USING ERRCODE='54000'; END IF;
 kind:=CASE WHEN mime LIKE 'image/%' THEN 'Fotografía' ELSE 'Archivo: '||safe_name END;
 mid:=flysea_chat_private.send_message(target,coalesce(nullif(btrim(caption),''),kind));
 INSERT INTO flysea_chat_private.attachments(message_id,filename,mime,bytes,has_caption) VALUES(mid,safe_name,mime,raw,btrim(coalesce(caption,''))<>'');
 RETURN mid;
END $f$;

CREATE FUNCTION flysea_chat_private.get_attachment(message_id uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid(); result jsonb;
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) THEN RAISE insufficient_privilege; END IF;
 SELECT jsonb_build_object('filename',a.filename,'mime',a.mime,'payload',encode(a.bytes,'base64')) INTO result
 FROM flysea_chat_private.attachments a JOIN flysea_chat_private.messages m ON m.id=a.message_id
 WHERE a.message_id=get_attachment.message_id AND ((m.sender=me AND flysea_chat_private.active(m.recipient)) OR (m.recipient=me AND flysea_chat_private.active(m.sender)));
 IF result IS NULL THEN RAISE insufficient_privilege; END IF;
 RETURN result;
END $f$;

CREATE OR REPLACE FUNCTION flysea_chat_private.thread(target uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE me uuid:=auth.uid();
BEGIN
 IF me IS NULL OR NOT flysea_private.allowed() OR NOT flysea_chat_private.active(me) OR NOT flysea_chat_private.active(target) OR target=me THEN RAISE insufficient_privilege; END IF;
 UPDATE flysea_chat_private.messages SET read_at=now() WHERE sender=target AND recipient=me AND read_at IS NULL;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.sent_at,t.id) FROM (SELECT m.id,m.sender,m.recipient,m.body,m.sent_at,m.read_at,CASE WHEN a.message_id IS NULL THEN NULL ELSE jsonb_build_object('filename',a.filename,'mime',a.mime,'size',a.size_bytes,'has_caption',a.has_caption) END AS attachment FROM flysea_chat_private.messages m LEFT JOIN flysea_chat_private.attachments a ON a.message_id=m.id WHERE (m.sender=me AND m.recipient=target) OR (m.sender=target AND m.recipient=me) ORDER BY m.sent_at DESC,m.id DESC LIMIT 100)t),'[]'::jsonb);
END $f$;

CREATE FUNCTION public.fs_chat_send_attachment(target uuid, caption text, filename text, mime text, payload text) RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $f$ SELECT flysea_chat_private.send_attachment(target,caption,filename,mime,payload) $f$;
CREATE FUNCTION public.fs_chat_get_attachment(message_id uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $f$ SELECT flysea_chat_private.get_attachment(message_id) $f$;
REVOKE ALL ON FUNCTION flysea_chat_private.send_attachment(uuid,text,text,text,text),flysea_chat_private.get_attachment(uuid),public.fs_chat_send_attachment(uuid,text,text,text,text),public.fs_chat_get_attachment(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION flysea_chat_private.send_attachment(uuid,text,text,text,text),flysea_chat_private.get_attachment(uuid),public.fs_chat_send_attachment(uuid,text,text,text,text),public.fs_chat_get_attachment(uuid) TO authenticated;