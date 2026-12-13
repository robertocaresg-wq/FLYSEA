"""Local access and push UI tests. No external requests, credentials or messages."""
from test_mobile import base, sync_playwright, shutil

with sync_playwright() as pw:
 for browser, device in [(pw.chromium,'Pixel 5'), (pw.webkit,'iPhone 13')]:
  b=browser.launch(executable_path=shutil.which('chromium') if browser==pw.chromium else None)
  p=b.new_page(**pw.devices[device],service_workers='block')
  p.set_default_timeout(10000)
  p.add_init_script('const nativeTimeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>nativeTimeout(fn,ms===5000?100:ms,...args)')
  p.on('pageerror',lambda e:print(e,flush=True))
  p.route("https://**/*",lambda r:r.abort())
  p.route("**/cuenta.js*",lambda r:r.fulfill(content_type="application/javascript",body="""
  window.Account={prefix:'test-',uid:'test',guard(){},client:{
    auth:{getSession:async()=>({data:{session:localStorage.test?{user:{id:'test'}}:null}})},
    rpc(name,args={}){
      if(name==='fs_notices'&&args.enabled!=null)window.enabled=args.enabled;
      const data=({fs_begin_login:{ticket:'demo'},fs_login_ready:true,
        fs_access:{admin:localStorage.test==='admin'},
        fs_notices:{pending:1,key:'A'.repeat(87),subscribed:!!window.enabled}})[name];
      return {abortSignal:async()=>({data})};
    }
  }};
  """))
  for path in ['visitas','drive','perfil','inicio']:
    p.route('**/'+path+'.js*',lambda r:r.fulfill(content_type='application/javascript',body=''))
  p.goto(base+'index.html')
  p.fill('[name=nickname]','Prueba')
  p.fill('[name=mail]','test@example.invalid')
  p.click('form button')
  p.get_by_text('Recibir enlace de acceso',exact=True).wait_for()
  p.evaluate("localStorage.test='user'")
  p.goto(base+'perfil.html')
  p.wait_for_selector('#documentMode')
  assert not p.locator('.noticeSettings').count()
  p.evaluate("localStorage.test='admin'")
  p.add_init_script("""Object.defineProperty(navigator,'standalone',{value:true});
  Object.defineProperty(window,'Notification',{value:{requestPermission:async()=>window.grant||'denied'}});
  window.PushManager=class {};
  const manager={getSubscription:async()=>null,subscribe:async()=>({endpoint:'https://web.push.apple.com/demo',unsubscribe:async()=>true})};
  Object.defineProperty(navigator,'serviceWorker',{value:{register:async()=>({}),ready:Promise.resolve({pushManager:manager}),addEventListener(){},getRegistration:async()=>null}});""")
  p.reload()
  p.check('.noticeSettings input')
  p.wait_for_selector('.pendingAccess')
  p.uncheck('.noticeSettings input')
  assert not p.is_visible('.pendingAccess')
  p.click('.noticeSettings button')
  p.get_by_text('Permite las notificaciones',exact=False).wait_for()
  p.evaluate("window.grant='granted'")
  p.click('.noticeSettings button')
  p.get_by_text('Desactivar avisos del teléfono',exact=True).click()
  p.get_by_text('Avisos del teléfono desactivados.',exact=True).wait_for()
  print(device,'OK')
  b.close()
