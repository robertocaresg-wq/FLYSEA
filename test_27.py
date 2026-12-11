import shutil
from test_mobile import base, server
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    page=browser.new_page(viewport={"width":320,"height":568},is_mobile=True,permissions=["geolocation"],geolocation={"latitude":-39.89,"longitude":-73.43})
    page.set_default_timeout(5000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
    for name in ["mar","mosca"]:
        page.goto(base+name+".html")
        page.locator("nav button",has_text="Actividad de los peces").click()
        page.wait_for_selector(".sol rect")
        assert page.locator(".sol rect").count()==24
        assert page.locator("div:has(> .sol) select").last.locator('option').count()==7
        page.locator("div:has(> .sol) select").last.select_option("6")
        assert page.locator('.sol').inner_text().find("Mayor")>=0
        page.locator(".sol button").click()
        assert page.locator(".sol.full").is_visible()
        page.locator(".sol button").click()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.evaluate("""localStorage.setItem('flysea-points',JSON.stringify([{name:'Trucha',type:'Captura',mode:'fly',date:'2025-12-07',site:'Ranco',lat:-40,lng:-72}]))""")
    page.goto(base+"perfil.html")
    page.locator("#view").select_option(index=1)
    page.locator("article button").click()
    page.locator("#view").select_option(index=6)
    assert page.locator("article").count()==1
    page.locator('#find').fill('mar')
    assert page.locator("article").count()==0
    page.locator('#find').fill('ranco')
    page.locator('#view').select_option(index=7)
    page.wait_for_selector("#map")
    assert not errors,errors
    print('Actividad y perfil OK')
    page.goto(base)
    page.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    page.context.set_offline(True)
    page.goto(base+'perfil.html')
    assert 'Trucha' in page.locator('#list').inner_text()
    page.goto(base+'mar.html')
    page.locator("nav button",has_text="Actividad de los peces").click()
    page.wait_for_selector(".sol rect")
    print('Offline OK')
    browser.close()
server.shutdown()
