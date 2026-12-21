'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const {createRequire} = require('node:module')
const root = process.env.VV_WEB_SOURCE || path.resolve(__dirname,'..')
const deps = createRequire(path.join(process.env.VV_WEB_DEPS || root, 'package.json'))
const {parse,compileScript} = deps('@vue/compiler-sfc')
const esbuild = deps('esbuild')
const {chromium} = require('playwright')
async function main(){
 const rel='src/views/vvHomework/'
 const drawer=fs.readFileSync(path.join(root,rel+'users/index.vue'),'utf8')
 assert.match(drawer,/<div[^>]*class="detail-actions">\s*<UserWorkSettings\b[\s\S]*?\/>\s*<UserCollection\b/)
 assert.equal(drawer.match(/<UserCollection\b/g).length,1)
 const component=fs.readFileSync(path.join(root,rel+'components/UserCollection.vue'),'utf8')
 const {descriptor,errors}=parse(component)
 assert.deepEqual(errors,[])
 const compiled=compileScript(descriptor,{id:'admin-switch-test',inlineTemplate:true}).content
 const result=await esbuild.build({stdin:{contents:compiled,loader:'ts'},bundle:true,write:false,format:'iife',globalName:'SwitchUnderTest',plugins:[{
  name:'fixture',setup(build){
   build.onResolve({filter:/^(vue|\/@\/)/},args=>({path:args.path,namespace:'test'}))
   build.onLoad({filter:/.*/,namespace:'test'},args=>({contents:args.path==='vue'?'module.exports=window.Vue':args.path.includes('authFunction')?'exports.auth=()=>window.canEdit':'exports.homeworkError=e=>e.message;exports.changeCollection=(...args)=>window.save(...args)'}))
  }
 }]})
 const routes={'/vue.js':fs.readFileSync(deps.resolve('vue/dist/vue.global.prod.js')),'/switch.js':result.outputFiles[0].contents,'/element.js':fs.readFileSync(deps.resolve('element-plus/dist/index.full.min.js'))}
 const pageHTML=`<!DOCTYPE html><meta charset="utf-8"><div id="app"></div><script src="/vue.js"></script><script src="/element.js"></script><script src="/switch.js"></script><script>
 window.canEdit=true;window.calls=[];window.refreshes=0;window.user=Vue.reactive({id:1,registrationId:'a',collection:{mode:'off',revision:0}})
 window.save=(u,m,signal)=>new Promise((yes,no)=>{calls.push({id:u.id,reg:u.registrationId,mode:m,rev:u.collection.revision});window.ok=()=>yes({data:{mode:m,revision:u.collection.revision+1}});window.bad=()=>no(new Error('保存失败'))})
 const app=Vue.createApp({setup:()=>()=>Vue.h(SwitchUnderTest.default,{key:user.registrationId,user,onUpdated:(id,reg,s)=>{if(user.id===id&&user.registrationId===reg)user.collection=s},onRefresh:()=>window.refreshes++})});app.use(ElementPlus);app.mount('#app')
 </script>`
 const server=http.createServer((req,res)=>{const s=routes[req.url];res.setHeader('Content-Type',s?'text/javascript':'text/html;charset=utf-8');res.end(s||pageHTML)})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 let browser
 try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
  const page=await browser.newPage()
  const origin='http://127.0.0.1:'+server.address().port
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  await page.goto(origin)
  const button=page.getByRole('button')
  const label=async text=>{await page.getByRole('button',{name:text,exact:true}).waitFor();assert.equal(await button.textContent(),text)}
  await label('开启采集');await button.click()
  await page.evaluate(()=>document.querySelector('button').click())
  assert.equal(await button.isDisabled(),true);assert.equal(await page.evaluate(()=>calls.length),1)
  await page.evaluate(()=>ok());await label('关闭采集');await button.click()
  await page.evaluate(()=>bad());await label('关闭采集');assert.equal(await page.getByRole('alert').innerText(),'保存失败')
  await button.click();await page.evaluate(()=>ok());await label('开启采集')
  const events=await page.evaluate(()=>calls)
  assert.deepEqual(events.map(e=>[e.mode,e.rev]),[['on',0],['off',1],['off',1]])
  await button.click()
  await page.evaluate(()=>{user.id=2;user.registrationId='b';user.collection={mode:'off',revision:0}})
  await page.evaluate(()=>ok());await label('开启采集');assert.equal(await page.evaluate(()=>user.collection.revision),0)
  await page.evaluate(()=>{user.collection=undefined});assert.ok(await button.isDisabled())
  await page.evaluate(()=>{window.canEdit=false;user.registrationId='c'});await button.waitFor({state:'detached'})
  console.log('PASS drawer placement, both labels, duplicate click, failed save, revisions, switch user, unknown state, permission')
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
}
main().catch(e=>{console.error(e);process.exitCode=1})
