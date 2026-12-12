from playwright.sync_api import sync_playwright,expect
from PIL import Image,TiffImagePlugin as T
import io
photo=io.BytesIO()
ex=Image.Exif()
ex[34853]={1:"S",2:tuple(map(T.IFDRational,[39,30,0])),3:"W",4:tuple(map(T.IFDRational,[72,30,0]))}
Image.new("RGB",(100,100)).save(photo,"JPEG",exif=ex)
from test_mobile import base,server
import os,shutil
site=os.getenv("SITE",base)
with sync_playwright() as pw:
 for browser,exe,device in [(pw.chromium,shutil.which('chromium'),'Pixel 5'),(pw.webkit,os.getenv('WEBKIT_PATH'),'iPhone 13')]:
    b=browser.launch(executable_path=exe)
    p=b.new_page(**pw.devices[device])
    p.set_default_timeout(10000)
    p.goto(site)
    p.get_by_text('Foto de perfil local',exact=True).click()
    p.set_input_files('#avatar','public/land-0.jpg')
    p.wait_for_function("document.querySelector('#portrait').naturalWidth>0")
    p.get_by_text('Mi perfil · Solo en este navegador',exact=True).click()
    p.fill('#nickname','Prueba')
    p.get_by_text('Guardar nombre',exact=True).click()
    p.reload()
    p.wait_for_function("document.querySelector('#portrait').naturalWidth>0")
    expect(p.locator('#welcome')).to_contain_text('Prueba')
    print(device,'avatar y bienvenida OK',flush=True)
    p.wait_for_function("!!navigator.serviceWorker.controller",timeout=45000)
    if browser==pw.webkit and site==base:
        server.shutdown()
        server.server_close()
    else:
        p.context.set_offline(True)
    p.goto(site+'mosca.html')
    p.get_by_role('button',name='Registrar captura',exact=True).click()
    p.set_input_files('#catchGallery',dict(name='gps.jpg',mimeType='image/jpeg',buffer=photo.getvalue()))
    p.wait_for_selector('#metadata button')
    assert p.input_value('#catchLat')!='-39.500000'
    p.locator('#metadata button').first.click()
    assert float(p.input_value('#catchLat'))==-39.5 and float(p.input_value('#catchLng'))==-72.5
    print(device,'offline y consentimiento GPS EXIF OK',flush=True)
    b.close()
