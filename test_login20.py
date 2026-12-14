from test_mobile import base, sync_playwright, shutil
import os
with sync_playwright() as pw:
 for engine,device in [(pw.webkit,'iPhone 13'),(pw.chromium,'Pixel 5')]:
  b=engine.launch(executable_path=shutil.which('chromium') if engine==pw.chromium else None)
  p=b.new_page(**pw.devices[device])
  p.set_default_timeout(12000)
  sent=[]
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  def auth(route):
   if '/rpc/fs_begin_login' in route.request.url:
    return route.fulfill(json={'approved':True})
   if '/auth/v1/otp' in route.request.url:
    sent.append(True)
    if len(sent)==1:return route.fulfill(json={})
    return route.fulfill(status=429,json={'code':'over_email_send_rate_limit','message':'email rate limit exceeded'})
   route.abort()
  p.route('https://*.supabase.co/**',auth)
  p.goto(os.getenv('SITE',base))
  p.fill('[name=nickname]','QA')
  p.fill('[name=mail]','qa@example.invalid')
  p.click('#fsLogin form button')
  p.get_by_text('Revisa tu correo y abre',exact=False).wait_for()
  assert not p.context.service_workers
  assert p.locator('#fsLogin form button').is_disabled()
  saved=p.evaluate("localStorage.getItem('flysea-auth-code-verifier')")
  assert saved
  p.reload()
  p.wait_for_selector('#fsLogin form button:disabled')
  p.evaluate("localStorage.removeItem('flysea-link-wait-v2')")
  p.fill('[name=nickname]','QA')
  p.fill('[name=mail]','qa@example.invalid')
  p.click('#fsLogin form button')
  p.get_by_text('El servicio alcanzó',exact=False).wait_for()
  assert p.evaluate("localStorage.getItem('flysea-auth-code-verifier')")==saved
  assert len(sent)==2 and not errors,errors
  print(device,'OK',flush=True)
  b.close()
