"""Prueba del SDK con respuestas locales, sin credenciales de terceros."""
import shutil, json, time
from test_mobile import base, server
from playwright.sync_api import sync_playwright, expect

user = dict(id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", email="ana@example.org", user_metadata={})
session = dict(user=user,access_token="test",refresh_token="refresh",expires_at=int(time.time())+3600,token_type="bearer")
profile = dict(name=None,admin=False)
payload={k:[] for k in ['points','routes','flies','queries','favorites']}
directory=dict(total=1,users=[dict(name="Ana",email=user["email"],status="Activa",registered="2025-02-01",last_access=None)])

def handle(route):
    req=route.request
    if req.url==base+"config.js":
        return route.fulfill(content_type="application/javascript",body='window.flyConfig={url:"https://test.supabase.co",key:"example"}')
    if req.url.startswith(base): return route.continue_()
    path=req.url.split('?')[0]
    if path.endswith('flysea_profile'):
        name=req.post_data_json['new_name']
        if name: profile['name']=name
        return route.fulfill(json=profile)
    if path.endswith('flysea_directory'):
        return route.fulfill(json=directory if profile['admin'] else {},status=200 if profile['admin'] else 403)
    if path.endswith('/logout'): return route.fulfill(status=204)
    if path.endswith('/user'): return route.fulfill(json=user)
    if path.endswith('/journals'): return route.fulfill(json=[dict(owner=user['id'],payload=payload,epoch='e',revision='r')])
    if path.endswith('/authorize'): return route.fulfill(body="Google")
    return route.abort()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page(viewport={'width':320,'height':600},service_workers="block",is_mobile=True)
    page.set_default_timeout(5000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route("**/*",handle)
    page.goto(base)
    page.locator('#google').click()
    assert 'provider=google' in page.url and 'code_challenge=' in page.url
    page.goto(base+'config.js')
    page.evaluate("s=>localStorage.setItem('flysea-auth',JSON.stringify(s))",session)
    page.goto(base+'perfil.html')
    page.locator('#fisher').fill('Ana')
    page.locator('#naming button').click()
    expect(page.locator('#notice')).to_contain_text("Sincronizado")
    page.locator('#editName').click()
    page.locator('#fisher').fill('Anita')
    page.locator('#naming button').click()
    expect(page.locator('#user')).to_contain_text('Anita')
    page.goto(base)
    expect(page.locator('#welcome')).to_contain_text('Anita')
    page.goto(base+'admin.html')
    expect(page.locator('#summary')).to_contain_text('Acceso restringido')
    assert 'ana@example.org' not in page.content()
    profile['admin']=True
    page.goto(base+'perfil.html')
    page.get_by_text('Administración').click()
    expect(page.locator('article')).to_contain_text('ana@example.org')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    profile['admin']=False
    page.get_by_text('Actualizar').click()
    expect(page.locator('#summary')).to_contain_text('Acceso restringido')
    assert not page.locator('article').count()
    page.goto(base+'perfil.html')
    expect(page.locator('#notice')).to_contain_text("Sincronizado")
    page.get_by_text("Cerrar sesión").click()
    expect(page.locator('#google')).to_be_visible()
    assert not page.evaluate("localStorage.getItem('flysea-auth')")
    assert not errors,errors
    print("Google PKCE, nombre, sesión, panel y revocación simulados OK")
    browser.close()
server.shutdown()
