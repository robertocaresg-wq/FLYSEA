from test_mobile import base, sync_playwright, shutil
import os,time
site=os.environ.get('SITE',base)
with sync_playwright() as pw:
 for engine,device in [(pw.webkit,'iPhone 13'),(pw.chromium,'Pixel 5')]:
  b=engine.launch(executable_path=shutil.which('chromium') if engine==pw.chromium else None)
  p=b.new_page(**pw.devices[device],service_workers='block')
  p.set_default_timeout(15000)
  calls=[]
  session=dict(user=dict(id='test',email='test@example.invalid',user_metadata={}),access_token='mock',refresh_token='test',expires_at=int(time.time())+3600,expires_in=3600,token_type='bearer')
  def handle(r):
    url=r.request.url
    calls.append(url.split('/')[-1])
    if 'grant_type=refresh_token' in url:return r.fulfill(json=session)
    if '/rpc/fs_access' in url:return r.fulfill(json={'admin':False})
    if '/rpc/flysea_profile' in url:return r.fulfill(json={'name':'QA','admin':False})
    r.abort()
  p.route('https://*.supabase.co/**',handle)
  p.goto(site)
  p.wait_for_selector('#fsLogin form')
  if device.startswith('iPhone'):
    assert p.get_by_text('Abrir FLYSEA en Chrome').get_attribute('href')=='googlechromes://flysea.onrender.com/'
  p.evaluate("""s=>{localStorage.setItem('flysea-link-wait-v2',Date.now()+300000);
    localStorage.setItem('flysea-auth',JSON.stringify(s));window.dispatchEvent(new Event('online'))}""",session)
  p.wait_for_selector('html:not(.locked) #welcome')
  p.evaluate("s=>localStorage.setItem('flysea-auth',JSON.stringify(s))",dict(session,expires_at=int(time.time())-600))
  p.reload()
  p.wait_for_selector('html:not(.locked) #welcome')
  assert any('grant_type=refresh_token' in x for x in calls),calls
  assert not any('otp' in x or 'fs_begin_login' in x for x in calls),calls
  print(device,'resume + refresh without email OK',flush=True)
  b.close()
