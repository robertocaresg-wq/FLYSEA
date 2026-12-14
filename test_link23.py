from test_mobile import base, sync_playwright, shutil
import os,time,hashlib,base64
site=os.getenv('SITE',base)
with sync_playwright() as pw:
 for engine,device in [(pw.webkit,'iPhone 13'),(pw.chromium,'Pixel 5')]:
  b=engine.launch(executable_path=shutil.which('chromium') if engine==pw.chromium else None)
  p=b.new_page(**pw.devices[device],service_workers='block')
  p.set_default_timeout(15000)
  sent=[]; exchanges=[]
  def api(r):
    url=r.request.url
    if '/rpc/fs_begin_login' in url:return r.fulfill(json={'approved':True})
    if '/auth/v1/otp' in url:
      sent.append(r.request.post_data_json['code_challenge'])
      if len(sent)==1:return r.fulfill(json={})
      return r.fulfill(status=429,json={'code':'over_email_send_rate_limit','message':'For security purposes, you can only request this after 23 seconds.'})
    if 'grant_type=pkce' in url:
      body=r.request.post_data_json
      exchanges.append(body['auth_code'])
      challenge=base64.urlsafe_b64encode(hashlib.sha256(body['code_verifier'].encode()).digest()).decode().rstrip('=')
      if body['auth_code']!='latest' or challenge!=sent[0]:
        return r.fulfill(status=400,json={'message':'code challenge does not match previously saved code verifier'})
      return r.fulfill(json=dict(user=dict(id='test',email='test@example.invalid',user_metadata={}),access_token='mock',refresh_token='test',expires_at=int(time.time())+3600,expires_in=3600,token_type='bearer'))
    if '/rpc/fs_access' in url:return r.fulfill(json={'admin':False})
    if '/rpc/flysea_profile' in url:return r.fulfill(json={'name':'QA','admin':False})
    r.abort()
  p.route('https://*.supabase.co/**',api)
  p.goto(site)
  p.fill('[name=nickname]','QA')
  p.fill('[name=mail]','qa@example.invalid')
  p.click('#fsLogin form button')
  p.get_by_text('Revisa tu correo y abre',exact=False).wait_for()
  p.evaluate("localStorage.removeItem('flysea-link-wait-v2')")
  p.click('#fsLogin form button')
  p.get_by_text('Aún es pronto',exact=False).wait_for()
  assert 0<p.evaluate("localStorage.getItem('flysea-link-wait-v2')-Date.now()")<=24000
  p.goto(site+'?code=old')
  p.get_by_text('No se pudo verificar este enlace',exact=False).wait_for()
  p.goto(site+'?code=latest')
  p.wait_for_selector('html:not(.locked) #welcome')
  p.goto(site+'?code=stale')
  p.wait_for_selector('html:not(.locked) #welcome')
  assert exchanges==['old','latest'] and 'code=' not in p.url,exchanges
  print(device,'PKCE OK',flush=True)
  b.close()
