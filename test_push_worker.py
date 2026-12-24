from test_mobile import base,sync_playwright,shutil
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which("chromium"))
 c=b.new_context(permissions=["notifications"])
 p=c.new_page()
 p.route("https://**/*",lambda r:r.abort())
 p.goto(base+'sw.js')
 p.evaluate("async()=>{await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready}")
 sw=c.service_workers[0]
 p.close()
 assert not c.pages
 sw.evaluate("self.dispatchEvent(new PushEvent('push'))")
 sw.evaluate("""async()=>{for(let attempt=0;attempt<50;attempt++){
   if((await self.registration.getNotifications()).some(n=>n.tag.startsWith('flysea-access:')))return;
   await new Promise(resolve=>setTimeout(resolve,100));
 }throw Error('Missing notification when closed')}""")
 print(sw.evaluate("async()=> (await self.registration.getNotifications()).map(n=>n.body)"))
 sw.evaluate("""async()=>{const [notification]=await self.registration.getNotifications(); self.clients.openWindow=async url=>{self.opened=url};self.dispatchEvent(new NotificationEvent('notificationclick',{notification}))}""")
 assert sw.evaluate('self.opened')==base+'admin.html?pendientes=1'
 print('target OK')
 b.close()
