from test_mobile import base
from playwright.sync_api import sync_playwright,expect
from PIL import Image
import os,shutil,io
photo=io.BytesIO()
ex=Image.Exif()
ex[34665]={36867:"2020:04:02 11:25:00"}
Image.new("RGB",(100,100)).save(photo,"JPEG",exif=ex)
with sync_playwright() as pw:
 for engine,device in [('chromium','Pixel 5'),('webkit','iPhone 13')]:
    browser=getattr(pw,engine).launch(executable_path=shutil.which('chromium') if engine=='chromium' else os.getenv('WEBKIT_PATH'))
    page=browser.new_page(**pw.devices[device])
    page.set_default_timeout(9000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.goto(os.getenv('SITE',base))
    expect(page.locator('#validity')).to_have_text('No registrada')
    page.screenshot(path='/tmp/'+engine+'.png')
    page.locator('#panel summary').first.click()
    page.fill('#expiry','2035-01-01')
    expect(page.locator('#validity')).to_have_text('Vigente')
    page.set_input_files('#pdf',dict(name='test.pdf',mimeType='application/pdf',buffer=b'%PDF-1.4'))
    expect(page.locator('#documentLink')).to_be_visible()
    assert page.evaluate("async()=> (await (await fetch(document.querySelector('#documentLink').href)).text())==='%PDF-1.4'")
    page.select_option('#appearance','dark')
    page.reload()
    expect(page.locator('#appearance')).to_have_value('dark')
    page.locator('#panel summary').first.click()
    expect(page.locator('#documentLink')).to_be_visible()
    assert page.evaluate("async()=> (await (await fetch(document.querySelector('#documentLink').href)).text())==='%PDF-1.4'")
    page.screenshot(path='/tmp/licencia-'+engine+'.png')
    page.locator('.modes button').last.click()
    page.get_by_role('button',name='Registrar captura',exact=True).click()
    page.set_input_files('#catchGallery',dict(name='foto.jpg',mimeType='image/jpeg',buffer=photo.getvalue()))
    page.locator('#metadata button').first.wait_for()
    assert page.input_value('#date')!='2020-04-02'
    page.locator('#metadata button').first.click()
    assert page.input_value('#date')=='2020-04-02'
    assert page.input_value('#caughtTime')=='11:25'
    assert not errors,errors
    print(engine,'licencia, PDF, tema, EXIF OK',flush=True)
    browser.close()
