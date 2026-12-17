"""Pruebas sin entregas reales ni cuentas de producción."""
from test_mobile import base, sync_playwright, shutil
from pathlib import Path
import re

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for device in ["Pixel 5","iPhone 13"]:
        p=browser.new_page(**pw.devices[device])
        p.set_default_timeout(4500)
        p.route("https://**/*",lambda r:r.fulfill(content_type="text/html",body="PDF"))
        for page in ["index","perfil"]:
            html=Path("public/"+page+".html").read_text()
            html=re.sub(r'<script\b.*?</script>', '',html,flags=re.S|re.I)
            p.route(base+page+".html*",lambda r:r.fulfill(content_type="text/html",body=html))
            p.goto(base+page+".html")
            p.evaluate("""()=>{
             document.documentElement.classList.remove('locked');
             window.Account={uid:'mock',guard(){},client:{rpc:async(n,a)=>{
              if(a.opened)localStorage.read=a.opened;
              if(a.onoff!=null)localStorage.enabled=String(a.onoff);
              return {data:{enabled:localStorage.enabled==='true',items:[2,1].map(volume=>({volume,date:'2026-12-17',file:'test'+volume,pending:volume===2&&!localStorage.read}))}}
             }}};
             navigator.serviceWorker.getRegistration=async()=>({pushManager:{getSubscription:async()=>({endpoint:'mock',toJSON:()=>({keys:{}})})}});
             window.Notification={permission:'granted',requestPermission:async()=>'granted'};
            }""")
            p.add_script_tag(path="public/revista.js")
            if page=="index":
                p.locator("dialog[open] button",has_text="Ver biblioteca").click()
                assert p.locator('dialog[open] img').first.get_attribute("alt").endswith("002")
                assert p.locator('dialog a').first.get_attribute("href").endswith("test2")
                p.locator("dialog[open] button",has_text="Leer").first.click()
                p.wait_for_function("localStorage.read==='2'")
                assert p.locator("#revistaLink span").is_hidden()
            else:
                p.locator("#revistaSettings button").first.click()
                p.wait_for_function("localStorage.enabled==='true'")
                p.locator("#revistaSettings button").last.click()
                p.wait_for_function("localStorage.enabled==='false'")
        p.close()
        print(device,"OK")
    c=browser.new_context(permissions=["notifications"])
    p=c.new_page()
    p.goto(base+"sw.js")
    p.evaluate("async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready}")
    sw=c.service_workers[0]
    p.close()
    assert not c.pages
    sw.evaluate("""async()=>{
      self.navigator.setAppBadge=async n=>self.total=n;
      await applyChatBadge(3);
      self.dispatchEvent(new PushEvent('push',{data:JSON.stringify({kind:'revista',volume:2,count:1})}));
      for(let i=0;i<50&&self.total!==4;i++)await new Promise(r=>setTimeout(r,50));
      const [notification]=await self.registration.getNotifications({tag:'flysea-revista:2'});
      if(self.total!==4||notification.body!=='Nueva edición de Revista FLYSEA disponible. Descubre nuestro volumen 002')throw Error('push');
      self.clients.openWindow=async url=>{self.opened=url};
      self.dispatchEvent(new NotificationEvent('notificationclick',{notification}));
      await combinedBadge('revista',0);
      if(self.total!==3||!self.opened.endsWith('index.html?revista=2'))throw Error('click');
    }""")
    print("push OK")
    browser.close()
