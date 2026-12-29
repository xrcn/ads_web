const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const Vue=require('vue')
const {compileScript,compileTemplate,parse}=require('vue/compiler-sfc')
const root=path.resolve(__dirname,'../src')
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
const digest='3'.repeat(64)
const flush=()=>new Promise(done=>setImmediate(done))

function evaluate(src,imports,memory){
 const js=ts.transpileModule(src,{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}})
 assert.deepEqual(js.diagnostics,[])
 const output={}
 new Function('require','exports','sessionStorage','localStorage',js.outputText)(
  key=>imports[key]||{},output,{getItem:()=>JSON.stringify({id:7})},
  {getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)})
 return output
}

function catalog(live=false){
 return {data:{managementMode:'full-v1',catalog:{active:live?187:186,highest:live?187:186,entries:[
  {versionCode:187,versionName:'next',sha256:digest,status:live?'PUBLISHED':'READY'},
  {versionCode:186,versionName:'prior',sha256:'2'.repeat(64),status:'PUBLISHED'}
 ]}}}
}

async function mount(t){
 const f={reads:0,writes:[],memory:new Map(),response:async()=>catalog(false)}
 const result=(id,stage)=>({data:{id,stage,class:'android',action:'publish',release:'187',artifactSHA256:digest,createdMS:1,elapsedMS:10}})
 const api={
  getReleases:async()=>({data:{managementMode:'full-v1',catalog:{active:100,highest:100,entries:[]}}}),
  androidReleases:async signal=>{f.reads++;return f.response(signal)},
  changeAndroidRelease:async(action,code,signal,id)=>{f.writes.push({action,code,id});return result(id,'AWAITING_APPROVAL')},
  getReleaseOperation:async id=>result(id,'VERIFIED')
 }
 // Vue mounts the actual parent and child. Only Element Plus and the DOM host are replaced.
 const empty={inheritAttrs:false,render:()=>Vue.h('div')}
 const imports={vue:{...Vue,resolveComponent:()=>empty,resolveDirective:()=>({})},
  'element-plus':{ElMessageBox:{confirm:async()=>{}},ElMessage:{info(){},success(){}}},
  '/@/api/vvHomework':{homeworkError:e=>e.message},'/@/api/vvHomework/releases':api}
 function compile(file,key){
  const filename=path.join(root,file)
  const parsed=parse(read(file),{filename})
  assert.deepEqual(parsed.errors,[])
  const script=compileScript(parsed.descriptor,{id:key})
  const template=compileTemplate({filename,id:key,source:parsed.descriptor.template.content,compilerOptions:{bindingMetadata:script.bindings}})
  assert.deepEqual(template.errors,[])
  const component=evaluate(script.content,imports,f.memory).default
  const setup=component.setup
  component.setup=(props,ctx)=>f[key]=setup(props,ctx)
  component.render=evaluate(template.code,imports,f.memory).render
  return component
 }
 imports['/@/components/vvHomework/AndroidReleases.vue']={default:compile('components/vvHomework/AndroidReleases.vue','phone')}
 const host=()=>({style:{}})
 const app=Vue.createRenderer({insert(el,p){el.parent=p},remove(el){el.parent=null},parentNode:el=>el.parent,nextSibling:()=>null,
  createElement:host,createText:host,createComment:host,setText(){},setElementText(){},patchProp(){},setScopeId(){}}).createApp(compile('views/vvHomework/releases/index.vue','page'))
 app.mount(host())
 t.after(()=>app.unmount())
 await flush()
 f.page.platform.value='android'
 await flush()
 assert.equal(f.phone.catalog.value.active,186)
 await f.phone.submit('publish',187)
 await flush()
 assert.equal(f.page.operation.value.stage,'AWAITING_APPROVAL')
 assert.equal(f.phone.disabled.value,true)
 return f
}

test('Android 受理后不提前刷新，终态必须等目录确认再开放写入',async t=>{
 const f=await mount(t)
 assert.equal(f.reads,1)
 const later=Promise.withResolvers()
 f.response=()=>later.promise
 const checking=f.page.checkOperation()
 await flush()
 assert.equal(f.reads,2)
 assert.equal(f.page.writeBlocked.value,true)
 assert.equal(f.phone.disabled.value,true)
 assert.deepEqual([...f.memory.values()],[f.writes[0].id])
 later.resolve(catalog(true))
 await checking
 await flush()
 assert.equal(f.phone.catalog.value.active,187)
 assert.equal(f.page.writeBlocked.value,false)
 assert.equal(f.phone.disabled.value,false)
 assert.equal(f.memory.size,0)
 await f.phone.submit('withdraw',187)
 assert.equal(f.writes.length,1)
})

test('目录失败、旧 READY、摘要冲突、现役缺失均保持原号与写锁，刷新成功才恢复',async t=>{
 const f=await mount(t)
 f.response=async()=>{throw Error('断开')}
 await f.page.checkOperation()
 await flush()
 assert.equal(f.page.writeBlocked.value,true)
 assert.equal(f.phone.disabled.value,true)
 assert.ok(f.phone.error.value)
 for(const invalid of ['stale','digest','missing','wrong-mode']){
  const value=catalog(invalid!=='stale')
  if(invalid==='digest')value.data.catalog.entries[0].sha256='4'.repeat(64)
  if(invalid==='missing')value.data.catalog.entries.shift()
  if(invalid==='wrong-mode')value.data.managementMode='read-only'
  f.response=async()=>value
  await f.phone.load()
  await flush()
  assert.equal(f.phone.disabled.value,true)
  assert.equal(f.page.writeBlocked.value,true)
  assert.deepEqual([...f.memory.values()],[f.writes[0].id])
  await f.phone.submit('withdraw',187)
  assert.equal(f.writes.length,1)
 }
 f.response=async()=>catalog(true)
 await f.phone.load()
 await flush()
 assert.equal(f.page.writeBlocked.value,false)
 assert.equal(f.phone.catalog.value.active,187)
 assert.equal(f.memory.size,0)
})

test('旧目录请求晚到不能覆盖终态读回，切到 Windows 核账仍要求 Android 确认',async t=>{
 const f=await mount(t)
 const old=Promise.withResolvers()
 f.response=()=>old.promise
 const previous=f.phone.load()
 f.response=async()=>catalog(true)
 await f.page.checkOperation()
 await flush()
 assert.equal(f.phone.catalog.value.active,187)
 old.resolve(catalog())
 await previous
 assert.equal(f.phone.catalog.value.active,187)
 const other=await mount(t)
 other.page.platform.value='windows'
 await flush()
 other.response=async()=>catalog(true)
 await other.page.checkOperation()
 await flush()
 assert.equal(other.reads,2)
 assert.equal(other.page.writeBlocked.value,false)
 assert.equal(other.memory.size,0)
})

test('确认框打开时版本成为现役，确认后不能提交撤回',async t=>{
 const f=await mount(t)
 f.response=async()=>catalog(true)
 await f.page.checkOperation()
 await flush()
 await f.phone.submit('withdraw',187)
 assert.equal(f.writes.length,1)
})
