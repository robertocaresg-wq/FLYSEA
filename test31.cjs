const {chromium,devices}=require("playwright"), assert=require("node:assert");
(async()=>{
const browser=await chromium.launch({executablePath:"/usr/bin/chromium",args:["--no-sandbox"]});
try{
for(const model of ["iPhone 13","Pixel 5"]){
 const ctx=await browser.newContext({...devices[model],ignoreHTTPSErrors:true,serviceWorkers:"block"});
 const page=await ctx.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 const origin=process.argv[2]||"http://localhost:8031";
 await page.route("**/*",r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 for(const name of ["index","mar","mosca","perfil","admin"]){
 await page.goto(origin+"/"+name+".html",{waitUntil:"load",timeout:30000});
 await page.waitForTimeout(300);
 console.log(model,name,await page.evaluate(()=>[document.body.innerText.slice(0,55),document.documentElement.scrollWidth,innerWidth]));
 if(name==="index")assert((await page.innerText("body")).includes("3.1"));
 if(name==="perfil"){
 await page.fill("#fisher","Prueba",{timeout:3000});await page.click("#naming button",{timeout:3000});
 await page.reload();await page.waitForTimeout(250);assert.equal(await page.inputValue("#fisher"),"Prueba");
 assert(await page.locator("#localAvatar").count());
 }
 if(name==="admin")assert((await page.innerText("#summary")).includes("restringido"));
 }
 console.log(errors);assert(!errors.length);await ctx.close();
}
}finally{await browser.close()}
})()
