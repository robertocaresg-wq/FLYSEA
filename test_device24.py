from test_mobile import base, sync_playwright, shutil
import os
site=os.getenv('SITE',base)
with sync_playwright() as pw:
 for engine,device in [(pw.webkit,'iPhone 13'),(pw.chromium,'Pixel 5')]:
  b=engine.launch(executable_path=shutil.which('chromium') if engine==pw.chromium else None)
  p=b.new_page(**pw.devices[device],service_workers='block')
  p.set_default_timeout(12000)
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.route('https://**.supabase.co/**',lambda r:r.abort())
  p.route('**/cuenta.js*',lambda r:r.fulfill(content_type='application/javascript',body="""
    window.Account={prefix:'mock-',get uid(){return localStorage.mock||''},guard(){},profile:async()=>({name:'QA'}),
    client:{auth:{getSession:async()=>({data:{session:localStorage.mock?{user:{id:'demo'}}:null}}),
      setSession:async()=>{localStorage.mock='demo';return {data:{session:true}}}},
    functions:{invoke:async(name,args)=>{
      if(name!=='device-access'||!localStorage.approved||args.body.proof_key!==localStorage.expected)throw Error();
      return {data:{access_token:'mock'}};
    }},
    rpc(name,args){
      if(name==='fs_device_request'){
        if(!localStorage.expected)localStorage.expected=args.proof_key;
        if(localStorage.expected!==args.proof_key||args.proof_key.length!==64)throw Error();
        return {abortSignal:async()=>({data:{state:localStorage.approved?'Aprobado':'Pendiente',ref:'ab123456'}})};
      }
      return {abortSignal:async()=>({data:{admin:false}})}
    }}}
  """))
  p.goto(site)
  p.fill('[name=nickname]','QA')
  p.fill('[name=mail]','qa@example.invalid')
  p.click('#fsLogin form button')
  p.get_by_text('Solicitud en revisión',exact=False).wait_for()
  p.reload()
  p.get_by_text('ab123456',exact=False).wait_for()
  p.evaluate("localStorage.approved='yes'")
  p.click('#fsLogin form button')
  p.wait_for_selector('html:not(.locked) #welcome')
  p.reload()
  p.wait_for_selector('html:not(.locked) #welcome')
  assert not errors,errors
  print(device,'pending, approved, resume OK',flush=True)
  b.close()
