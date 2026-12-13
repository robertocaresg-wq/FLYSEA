"""Prueba de integración con fotos de prueba, GPS y servicios simulados."""
from pathlib import Path
import json
import os
import shutil
from playwright.sync_api import sync_playwright
from test_mobile import base, server


def fixtures(r):
    url = r.request.url
    if url.startswith(base):
        return r.continue_()
    if "nominatim" in url:
        data = {"address": {"country_code":"cl","state":"Región de La Araucanía","town":"Toltén","suburb":"Centro"}}
    elif "marine-api" in url:
        from urllib.parse import parse_qs,urlparse
        day=parse_qs(urlparse(url).query)["start_date"][0]
        data={"hourly":{"time":[day+f"T{i:02}:00" for i in range(24)],"sea_surface_temperature":[14.2]*24}}
    else:
        return r.abort()
    r.fulfill(json=data,headers={"Access-Control-Allow-Origin":"*"})


def test(browser, mode, width):
    errors=[]
    def new():
        p=browser.new_page(viewport={"width":width,"height":800},has_touch=True,is_mobile=True,
            permissions=["geolocation"],geolocation={"latitude":-39.25233,"longitude":-73.22383},service_workers="block")
        p.on("console",lambda m:print(m.text[:100]) if m.type=="warning" else None)
        p.on("pageerror",lambda e: errors.append(str(e)))
        p.route("https://**/*",fixtures)
        p.set_default_timeout(5500)
        p.goto(base+mode+".html")
        return p
    page=new()
    tap=lambda s:page.get_by_role("button",name=s,exact=True).tap()
    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    tap("Registrar captura")
    assert not page.is_visible("#catchFields")
    fits()
    page.set_input_files("#catchGallery" if mode=="mar" else "#catchCamera","public/mar.jpg")
    page.wait_for_function("document.querySelector('#nearStatus').innerText.includes('Río Toltén') && document.querySelector('#chile').checked")
    assert page.input_value("#site")==("Río Toltén" if mode=="mosca" else "")
    assert page.input_value("#commune")=="Toltén"
    assert page.input_value("#caughtTime")
    page.fill("#species","Lenguado" if mode=="mar" else "Salmón chinook")
    page.fill("#length","33")
    page.fill("#weight","1.25")
    page.select_option("#outcome","Devolución")
    page.fill("#date","2026-12-11")
    if mode=="mar":
        page.wait_for_function("document.querySelector('#waterTemp').innerText.includes('14.2')")
        assert "Bajo talla" in page.inner_text("#catchLaw")
    else:
        assert "Período de referencia" in page.inner_text("#catchLaw")
    fits()
    page.tap("#confirmCatch")
    page.wait_for_selector("#catchSaved img")
    fits()
    assert page.is_checked("#catchSaved input")
    with page.expect_download() as saved:
        tap("Descargar original")
    assert saved.value.path().read_bytes()==Path('public/mar.jpg').read_bytes()
    with page.expect_download() as saved:
        tap("Descargar ficha")
    private=saved.value.path().read_bytes()
    assert private[:2]==b'\xff\xd8' and private!=Path("public/mar.jpg").read_bytes()
    page.evaluate("""() => {
        Object.defineProperty(navigator,"canShare",{value:()=>true})
        Object.defineProperty(navigator,"share",{value:async({files})=>window.sharedSize=files[0].size})
    }""")
    tap("Compartir ficha")
    assert page.evaluate("window.sharedSize")==len(private)
    page.uncheck("#catchSaved input")
    page.wait_for_function("document.querySelector('#catchSaved img').naturalWidth>0")
    with page.expect_download() as saved:
        tap("Descargar ficha")
    assert saved.value.path().read_bytes()!=private
    page.reload()
    tap("Mis registros")
    tap("Ver fotografía y ficha")
    page.wait_for_selector("#places img")
    assert page.is_checked("#places input")
    tap("Volver al menú")
    tap("Respaldo e importación")
    with page.expect_download() as saved:
        page.tap("#backup")
    path=saved.value.path()
    record=json.loads(path.read_text())["points"][0]
    assert record["weight"]=="1.25" and record["outcome"]=="Devolución"
    assert record["temp"]==(14.2 if mode=="mar" else None)
    original=page
    page=new()
    tap("Respaldo e importación")
    page.set_input_files("#import",path)
    page.wait_for_function("document.querySelector('#status').textContent.includes('importado')")
    tap("Volver al menú")
    tap("Mis registros")
    tap("Ver fotografía y ficha")
    page.wait_for_selector("#places img")
    with page.expect_download() as saved:
        tap("Descargar original")
    assert saved.value.path().read_bytes()==Path('public/mar.jpg').read_bytes()
    assert not errors,errors
    page.close()
    original.close()
    print(mode,width,"captura, norma, privacidad, original y restauración OK")


with sync_playwright() as pw:
    engine=os.environ.get("ENGINE","chromium")
    browser=getattr(pw,engine).launch(executable_path=os.environ.get("BROWSER_PATH") or shutil.which(engine))
    test(browser,"mar",320)
    test(browser,"mosca",390)
    browser.close()
server.shutdown()
