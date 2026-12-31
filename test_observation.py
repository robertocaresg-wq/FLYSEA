"""Test local observation flow in both fishing modes; no account or live records touched."""
import json
import os
import time
from playwright.sync_api import sync_playwright
from test_mobile import base, server

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("BROWSER_PATH"),args=["--no-sandbox"])
    for mode,filename in [("fly","mosca"),("sea","mar")]:
        page=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,service_workers="block")
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        user={"id":"test-observation","email":"qa@example.invalid","user_metadata":{}}
        session={"user":user,"access_token":"fake.test.token","refresh_token":"test","expires_at":int(time.time())+3600}
        page.add_init_script("localStorage.setItem('flysea-auth', "+json.dumps(json.dumps(session))+")")
        def route(r):
            url=r.request.url
            if url.startswith(base): return r.continue_()
            if "supabase.co" in url:
                name=url.split("/")[-1].split("?")[0]
                data={"fs_access":{"admin":False},"flysea_birth_date":{"dob":"1980-01-01","today":"2026-12-30"},"user":user,"fs_coast_feed":{"extra":[],"groups":[],"stamp":"2026-12-30"}}.get(name,[])
                return r.fulfill(json=data,headers={"Access-Control-Allow-Origin":"*"})
            r.abort()
        page.route("**/*",route)
        page.set_default_timeout(8000)
        page.goto(base+filename+".html")
        page.evaluate("""([mode])=>localStorage.setItem('flysea-test-observation-points',JSON.stringify([{name:'Anterior',type:'Captura',mode,lat:-40,lng:-73,date:'2026-12-01'}]))""",[mode])
        page.reload()
        page.wait_for_selector("html:not(.locked)",state="attached")
        page.get_by_role("button",name="Mis registros",exact=True).tap()
        page.get_by_role("button",name="Registrar observación",exact=True).tap()
        page.locator("#observationName").fill("Avistamiento de prueba")
        page.locator("#observationSite").fill("Río de prueba")
        page.locator("#observationSpecies").fill("Peladilla por confirmar")
        page.locator("#observationNotes").fill("Anotación de prueba sin identificación confirmada.")
        page.get_by_role("button",name="Guardar observación",exact=True).tap()
        page.locator("#observationStatus").wait_for(state="visible")
        assert "Observación guardada" in page.locator("#observationStatus").inner_text()
        rows=page.evaluate("JSON.parse(localStorage.getItem('flysea-test-observation-points'))")
        assert len(rows)==2 and rows[0]["name"]=="Anterior"
        assert rows[1]["type"]=="Observación" and rows[1]["lat"] is None and rows[1]["lng"] is None
        page.reload()
        page.wait_for_selector("html:not(.locked)",state="attached")
        page.get_by_role("button",name="Mis registros",exact=True).tap()
        assert "Peladilla por confirmar" in page.locator("#places").inner_text()
        assert page.locator("#places").get_by_role("button",name="Ver mapa",exact=True).count()==1
        assert page.locator("#places").get_by_role("button",name="Compartir observación",exact=True).count()==1
        page.get_by_role("button",name="Nuevo registro de pesca").tap()
        page.locator("#photoStart").wait_for(state="visible")
        assert page.get_by_role("button",name="Registrar un lugar o continuar sin foto").is_visible()
        page.get_by_role("button",name="Volver al menú").tap()
        page.get_by_role("button",name="Respaldo e importación").tap()
        with page.expect_download() as info: page.locator("#backup").tap()
        data=json.loads(info.value.path().read_text())
        assert data["points"]==rows
        page.locator("#import").set_input_files({"name":"respaldo.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
        page.wait_for_function("document.querySelector('#status').textContent.includes('importado')")
        assert not errors,errors
        print(mode,"observación, captura, persistencia y respaldo OK")
        page.close()
    browser.close()
server.shutdown()
