"""Ejecutar con python test_mobile.py y Playwright instalado."""
import json
import os
import shutil
import threading
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from zoneinfo import ZoneInfo

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory="public")

    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/"
day = datetime.now(ZoneInfo("America/Santiago")).date().isoformat()
weather = {
    "daily": {"time": [day], "sunrise": [day+"T06:00"], "sunset": [day+"T20:00"]},
    "hourly": {"time": [day+f"T{i:02}:00" for i in range(24)]},
}
for key in ("wave_height", "wave_period", "sea_surface_temperature", "sea_level_height_msl",
            "wind_speed_10m", "surface_pressure", "cloud_cover", "temperature_2m"):
    weather["hourly"][key] = [abs(i%12-6) for i in range(24)]


weather["hourly"]["sea_level_height_msl"][19]=0


def external(route):
    if "open-meteo.com" in route.request.url:
        marine = "marine-api" in route.request.url
        data = {"hourly": {key: values for key, values in weather["hourly"].items()
                           if key == "time" or key.startswith(("sea_", "wave_")) == marine}}
        if not marine:
            data["daily"] = weather["daily"]
        route.fulfill(json=data, headers={"Access-Control-Allow-Origin": "*"})
    elif route.request.url.startswith(base):
        route.continue_()
    else:
        route.abort()


def check(width, height, mode):
    page = browser.new_page(service_workers="block",viewport=dict(width=width, height=height), has_touch=True,
                            is_mobile=width < 1000, permissions=["geolocation"],
                            geolocation=dict(latitude=-39.89, longitude=-73.43))
    errors = []
    page.on("pageerror", lambda error: (errors.append(error), print(error)))
    page.route("**/*", external)
    page.set_default_timeout(3000)
    page.goto(base)
    point = dict(lat=-39, lng=-73, name="Anterior", mode=mode)
    route = dict(track=[point, dict(point, lat=-40)], meters=100, date=day)
    page.evaluate("""([p,r])=>{
        localStorage.setItem('flysea-points', JSON.stringify([p]));
        localStorage.setItem('flysea-routes', JSON.stringify([r]));
        localStorage.setItem("flysea-flies", JSON.stringify([{id:"1",name:"Mosca",photo:"data:image/jpeg;base64,/9j/"}]));
    }""", [point, route])
    page.locator(".modes button").nth(int(mode == "fly")).tap()
    page.wait_for_selector("nav button")
    def tap(name):
        page.get_by_role("button", name=name, exact=True).tap()
    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url
    fits()
    assert page.locator("nav button").first.inner_text()=="Condiciones de pesca"
    for title in page.locator("nav button").all_text_contents():
        tap(title)
        fits()
        if title == "Condiciones de pesca":
            page.wait_for_selector(".curve svg")
            chart = page.locator(".curve:visible")
            assert chart.locator("svg").text_content().find("24:00") >= 0
            rail=chart.locator(".rail")
            rail.evaluate("(el)=>el.scrollLeft=180")
            page.wait_for_timeout(80)
            assert rail.evaluate("(el)=>el.scrollLeft")>0 or width>=1000
            tap("Ampliar gráfico")
            page.wait_for_selector(".plotbox.enlarged")
            page.wait_for_timeout(200)
            assert page.locator(".plotbox.enlarged").bounding_box()["width"]>=page.evaluate("innerWidth")-5
            tap("Cerrar gráfico")
            page.wait_for_timeout(200)
            if mode=="fly":
                for title in ("Aire","Presión","Viento"):
                    tap(title)
                    assert title in page.get_attribute(".curve svg","aria-label")
                fits()
            if mode=="sea":
                assert "Corral · Los Ríos" in page.inner_text(".coast")
                assert page.locator(".hours tbody tr").count()==24
                assert "12:00" in page.inner_text(".extremes")
                assert "06:00" in page.inner_text(".extremes")
                assert "18:00–19:00" in page.inner_text(".extremes")
                for plot in ["Olas","Viento","Presión","Agua","Período","Pique","Nivel"]:
                    tap(plot)
                    assert plot in page.get_attribute(".curve svg","aria-label")
                fits()
                page.select_option(".filters select",label="Valparaíso")
                page.wait_for_selector(".hours table")
                assert "Valparaíso" in page.inner_text(".coast")
                fits()
                if width==390:
                    page.screenshot(path="/tmp/"+engine+"-marine.png")
        if title=="Horas de mayor pique":
            page.wait_for_selector(".curve:visible svg")
            assert "Pique estimado" in page.locator(".curve:visible svg").get_attribute("aria-label")
        tap("Volver al menú")
    tap("Mapa y GPS")
    tap("Mi ubicación GPS")
    page.wait_for_function("document.querySelector('#status').innerText.includes('Precisión')")
    tap("Registrar lugar o captura")
    page.tap("#noPhoto")
    if mode == "sea":
        page.select_option("#water", label="Playa")
        assert page.locator("#speciesList option").first.get_attribute("value") == "Corvina"
    page.fill("#name", "Nuevo")
    page.evaluate("window.write=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error()};true")
    tap("Guardar registro")
    assert page.input_value("#name") == "Nuevo"
    page.evaluate("Storage.prototype.setItem=window.write;true")
    tap("Guardar registro")
    page.reload()
    tap("Mis registros")
    assert page.locator("#places article").count() == 2
    page.locator("#places button").first.tap()
    assert page.is_visible("#map")
    tap("Volver al menú")
    tap("Respaldo e importación")
    with page.expect_download() as download:
        page.tap("#backup")
    path = download.value.path()
    data = json.loads(path.read_text())
    assert data["points"][0] == point and data["routes"] == [route]
    assert data["flies"][0]["name"] == "Mosca"
    page.set_input_files("#import", path)
    page.wait_for_function("document.querySelector('#status').innerText.includes('importado')")
    assert page.evaluate("JSON.parse(localStorage['flysea-points']).length") == 2
    assert not errors, errors
    page.close()
    print(width, height, mode, "OK")


if __name__=="__main__":
    with sync_playwright() as pw:
        engine=os.environ.get("ENGINE","chromium")
        browser = getattr(pw,engine).launch(executable_path=os.environ.get("BROWSER_PATH") or shutil.which(engine))
        for size in [(320, 568), (390, 844), (844, 390), (1280, 800)]:
            for mode in ["sea", "fly"]:
                check(*size, mode)
        page=browser.new_page(service_workers="block",viewport=dict(width=320,height=568),permissions=[])
        page.set_default_timeout(5000)
        page.route("**/*",external)
        page.route("https://marine-api.open-meteo.com/**",lambda r:r.abort())
        page.goto(base+"mar.html")
        page.locator("nav button").first.click()
        page.wait_for_selector(".hours table")
        assert "GPS no disponible" in page.inner_text(".coast")
        assert "Pronóstico parcial" in page.inner_text(".result")
        assert "▲" not in page.inner_text(".extremes")
        page.route("https://api.open-meteo.com/**",lambda r:r.abort())
        page.select_option(".filters select",label="Arica")
        page.wait_for_selector(".result button")
        assert not page.locator(".hours table").count()
        page.unroute("https://api.open-meteo.com/**")
        page.unroute("https://marine-api.open-meteo.com/**")
        page.locator(".result button").click()
        page.wait_for_selector(".hours table")
        page.evaluate("""() => {
            navigator.geolocation.getCurrentPosition = cb => setTimeout(() => cb({coords:{latitude:-39.89, longitude:-73.43}}), 300);
            document.querySelector('.coast button').click()
        }""")
        page.select_option(".filters select",label="Puerto Montt")
        page.wait_for_timeout(500)
        assert "Puerto Montt · Los Lagos" in page.inner_text(".coast")
        print("GPS denegado, datos parciales, reintento y selección manual OK")
        browser.close()
    server.shutdown()
