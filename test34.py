import os,shutil,time,json
from playwright.sync_api import sync_playwright
site=os.environ.get('SITE','http://127.0.0.1:8910/')
with sync_playwright() as pw:
 for device in os.getenv('DEVICES','desktop,Pixel 5,iPhone 13').split(','):
    print(device,flush=True)
    b=pw.webkit.launch() if device.startswith('iPhone') else pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=b.new_page(**({} if device=='desktop' else pw.devices[device]),service_workers='block')
    p.set_default_timeout(10000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    for path in ['','perfil.html','admin.html','mar.html','mosca.html']:
        p.goto(site+path)
        p.wait_for_selector('#fsLogin form')
        assert p.locator('input').count()==2
        if path=='admin.html':
            assert p.locator('input[type=password]').count()==1
        else:
            assert p.locator('input[type=password]').count()==0
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),path
    p.fill('[name=mail]','roberto.caresg@gmail.com')
    p.get_by_text('Acceso de administrador',exact=True).click()
    p.wait_for_selector('input[type=password]')
    p.goto(site)
    if os.getenv('LIVE_ONLY'):
        assert not errors,errors
        b.close()
        continue
    user=dict(id='a1',email='qa@example.invalid',user_metadata={})
    session=dict(user=user,access_token='test',refresh_token='mock',expires_at=int(time.time())+3600)
    def handle(route):
        key=route.request.url.split('/')[-1].split('?')[0]
        data={'fs_device_request':dict(state='Pendiente',ref='12345678'),'fs_devices':[dict(id='12345678',device='iPhone',email='test@example.invalid',name='QA',state='Pendiente')],'fs_access':{'admin':True},'flysea_profile':dict(name='QA',admin=True),'user':user,'fs_manage':dict(users=[dict(id='a2',name='Prueba',email='qa@example.invalid',state='Pendiente',visits=0)],events=None),'fs_admin':dict(stats={},profiles=[],audit=[])}.get(key,[])
        route.fulfill(json=data)
    p.route('https://*.supabase.co/**',handle)
    p.fill('[name=nickname]','QA')
    p.fill('[name=mail]',user['email'])
    p.click('#fsLogin button')
    p.get_by_text('Solicitud en revisión',exact=False).wait_for()
    p.goto(site+'admin.html')
    p.route('**/auth/v1/token?grant_type=password',lambda route: route.fulfill(json=dict(session,expires_in=3600,token_type='bearer',user={**user,'email':'roberto.caresg@gmail.com'})))
    p.fill('[name=email]','roberto.caresg@gmail.com')
    p.fill('[name=password]','simulated-only')
    p.click('#fsLogin button')
    p.get_by_text('Autorizar dispositivo',exact=True).wait_for()
    p.get_by_text('Actividad de usuarios',exact=True).wait_for()
    p.get_by_text('Visitas por día, dispositivo y sección').click()
    p.get_by_text('Visitas diarias',exact=True).wait_for()
    p.get_by_text('Accesos y cambios recientes').click()
    p.get_by_text('Aún no hay solicitudes',exact=False).wait_for()
    p.goto(site+'admin.html?clave=1')
    p.fill('[name=first]','test-simulated')
    p.fill('[name=repeat]','test-mismatch')
    p.get_by_text('Guardar contraseña',exact=True).click()
    p.get_by_text('Las contraseñas no coinciden.').wait_for()
    p.fill('[name=repeat]','test-simulated')
    p.get_by_text('Guardar contraseña',exact=True).click()
    p.get_by_text('Contraseña guardada.',exact=False).wait_for()
    assert not p.input_value('[name=first]')
    p.reload()
    p.get_by_text('Autorizar dispositivo',exact=True).wait_for()
    for path in ['','perfil.html','admin.html','mar.html','mosca.html']:
        p.goto(site+path)
        p.wait_for_selector('html:not(.locked)')
        if path=='perfil.html':
            p.get_by_text('¡Hola, QA!').wait_for()
            p.get_by_text('Administración',exact=True).wait_for()
            p.set_input_files('#localAvatar','public/icon-192.png')
            p.wait_for_function('document.querySelector("#portrait").naturalWidth>0')
        if path=='admin.html':p.get_by_text('Autorizar dispositivo',exact=True).wait_for()
        print(path,errors,flush=True)
    assert not errors,errors
    b.close()
