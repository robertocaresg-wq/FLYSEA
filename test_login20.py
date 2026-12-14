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
   if '/rpc/fs_device_request' in route.request.url:
    return route.fulfill(json={'state':'Pendiente','ref':'qa123456'})
   if '/auth/v1/otp' in route.request.url:
    sent.append(True)
    return route.abort()
   route.abort()
  p.route('https://*.supabase.co/**',auth)
  p.goto(os.getenv('SITE',base))
  p.fill('[name=nickname]','QA')
  p.fill('[name=mail]','qa@example.invalid')
  p.click('#fsLogin form button')
  p.get_by_text('Solicitud en revisión',exact=False).wait_for()
  assert not p.context.service_workers
  p.reload()
  p.get_by_text('Consultar estado',exact=True).wait_for()
  p.click('#fsLogin form button')
  assert not sent and not errors,errors
  print(device,'No email OK',flush=True)
  b.close()
