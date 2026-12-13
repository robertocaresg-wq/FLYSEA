from test_mobile import base,sync_playwright,shutil
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which("chromium"))
 c=b.new_context(permissions=["notifications"])
 p=c.new_page()
 p.route("https://**/*",lambda r:r.abort())
 p.goto(base+'sw.js')
 p.evaluate("async()=>{await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready}")
 sw=c.service_workers[0]
 sw.evaluate("self.dispatchEvent(new PushEvent('push'))")
 p.wait_for_function("async()=> (await (await navigator.serviceWorker.ready).getNotifications()).some(n=>n.tag==='flysea-access')",timeout=5000)
 print(p.evaluate("async()=> (await (await navigator.serviceWorker.ready).getNotifications()).map(n=>n.body)"))
 sw.evaluate("""async()=>{const [notification]=await self.registration.getNotifications(); self.clients.openWindow=async url=>{self.opened=url};self.dispatchEvent(new NotificationEvent('notificationclick',{notification}))}""")
 assert sw.evaluate('self.opened')==base+'admin.html?pendientes=1'
 print('target OK')
 b.close()
