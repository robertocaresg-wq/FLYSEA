"""Ejecutar con python test_mobile.py y Playwright instalado."""
import json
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
            "wind_speed_10m", "surface_pressure", "cloud_cover"):
    weather["hourly"][key] = list(range(24))


def external(route):
    if "open-meteo.com" in route.request.url:
        route.fulfill(json=weather, headers={"Access-Control-Allow-Origin": "*"})
    elif route.request.url.startswith(base):
        route.continue_()
    else:
        route.abort()


def check(width, height, mode):
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=True,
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
    for title in page.locator("nav button").all_text_contents():
        tap(title)
        fits()
        if title == "Condiciones de pesca":
            page.wait_for_selector(".result svg")
        tap("Volver al menú")
    tap("Mapa y GPS")
    tap("Mi ubicación GPS")
    page.wait_for_function("document.querySelector('#status').innerText.includes('Precisión')")
    tap("Registrar lugar o captura")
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


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for size in [(320, 568), (390, 844), (844, 390), (1280, 800)]:
        for mode in ["sea", "fly"]:
            check(*size, mode)
    browser.close()
server.shutdown()
