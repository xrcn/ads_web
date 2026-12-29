const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { parse, compileScript, compileTemplate } = require('vue/compiler-sfc')
const ts = require('typescript')

function evaluate(text, imports) {
 const result = ts.transpileModule(text, {reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
 assert.deepEqual(result.diagnostics,[])
 const output = {}
 new Function('require','exports',result.outputText)(name => imports[name] || {},output)
 return output
}

function component(file, api, props={}) {
 const filename = path.resolve(__dirname,'../src',file)
 const {descriptor,errors} = parse(fs.readFileSync(filename,'utf8'),{filename})
 assert.deepEqual(errors,[])
 const script=compileScript(descriptor,{id:'release'})
 const template=compileTemplate({filename,id:'release',source:descriptor.template.content,compilerOptions:{bindingMetadata:script.bindings}})
 assert.deepEqual(template.errors,[])
 const imports={
  vue:{...require('vue'),onMounted(){},onBeforeUnmount(){}},
  'element-plus':{ElMessageBox:{confirm:async()=>{}},ElMessage:{success(){},info(){}}},
  '/@/api/vvHomework/releases':api,'/@/api/vvHomework':{homeworkError:e=>e.message}
 }
 return evaluate(script.content,imports).default.setup(props,{expose(){},emit(){}})
}

test('六种写操作保留同一操作号，禁用登录态自动重放，状态查询仅取当前受理件',async()=>{
 const reqs=[]
 const api=evaluate(fs.readFileSync(path.resolve(__dirname,'../src/api/vvHomework/releases.ts'),'utf8'),{
  '/@/utils/request':{default:async r=>{reqs.push(r);return {code:0}}}
 })
 const id='a'.repeat(32), source='b'.repeat(32), signal=new AbortController().signal
 await api.changeRelease('publish',102,signal,id,source)
 await api.changeAndroidRelease('withdraw',187,signal,id)
 await api.cleanupReleasePackages([99],signal,id)
 await api.saveReleasePolicy({revision:1,mode:'manual'},signal,id)
 await api.uploadRelease({size:1},'test',signal,()=>{},id)
 await api.editAnnouncement('android',187,'r','n',signal,id)
 for(const r of reqs){
  assert.equal(r.headers?.['X-Release-Operation'],id)
  assert.equal(r.__retriedAfterTokenRefresh,true)
 }
 assert.equal(reqs[0].headers['X-Release-Source'],source)
 assert.equal(reqs[4].headers['Content-Type'],'application/zip')
 await api.getReleaseOperation(id,signal)
 assert.deepEqual(reqs.at(-1).params,{operation:'status',id})
 assert.match(reqs.at(-1).url,/\/release\/list$/)
})

const windows='views/vvHomework/releases/index.vue'
const android='components/vvHomework/AndroidReleases.vue'
const catalog={active:101,highest:101,policyRevision:1,entries:[{sequence:101,status:'PUBLISHED'},{sequence:102,status:'READY'}]}
test('只读模式同时禁止 Windows 和 Android 发起写请求',async()=>{
 let writes=0
 const api={
  getReleases:async()=>({data:{managementMode:'read-only',catalog}}),
  androidReleases:async()=>({data:{managementMode:'read-only',catalog:{...catalog,entries:[]}}}),
  changeRelease:async()=>{writes++},changeAndroidRelease:async()=>{writes++}
 }
 const pc=component(windows,api),phone=component(android,api)
 await pc.load()
 await phone.load()
 await pc.change('publish',catalog.entries[1])
 await phone.submit('publish',187)
 assert.equal(writes,0)
 assert.equal(pc.writeBlocked.value,true)
 assert.equal(phone.disabled.value,true)
})

test('正式发布响应中断后只核账，不重发，未决和等待批准均不显示完成',async()=>{
 let id='', stage='UNKNOWN', writes=0
 const memory=new Map()
 const prev=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}})
 try {
  const api={
   getReleases:async()=>({data:{managementMode:'full-v1',catalog}}),
   changeRelease:async(_op,_n,_signal,key)=>{writes++;id=key;throw Error('中断')},
   getReleaseOperation:async(key)=>({data:{id:key,stage,class:'pc',action:'publish',release:'102',createdMS:100,elapsedMS:5}})
  }
  const page=component(windows,api)
  await page.load()
  await page.change('publish',catalog.entries[1])
  assert.match(id,/^[a-f0-9]{32}$/)
  const reopened=component(windows,api)
  await reopened.load()
  await reopened.checkOperation()
  assert.equal(reopened.operation.value.stage,'UNKNOWN')
  await reopened.change('publish',catalog.entries[1])
  stage='AWAITING_APPROVAL'
  await reopened.checkOperation()
  assert.equal(reopened.operation.value.stage,stage)
  await reopened.change('publish',catalog.entries[1])
  assert.equal(writes,1)
  stage='VERIFIED'
  await reopened.checkOperation()
  assert.equal(reopened.operation.value.stage,'VERIFIED')
 } finally {
  if(prev)Object.defineProperty(globalThis,'sessionStorage',prev)
  else delete globalThis.sessionStorage
 }
})

test('长说明随 UTF-8 上传正文传输，旧 ZIP 接口保持兼容',async()=>{
 const reqs=[]
 const api=evaluate(fs.readFileSync(path.resolve(__dirname,'../src/api/vvHomework/releases.ts'),'utf8'),{
  '/@/utils/request':{default:async r=>{reqs.push(r);return {code:0}}}
 })
 const id='d'.repeat(32), file=new Blob([new Uint8Array([80,75,3,4,255])]), signal=new AbortController().signal
 const notes='测'.repeat(3000)
 await api.uploadRelease(file,notes,signal,()=>{},id)
 const req=reqs[0]
 assert.equal(req.headers['Content-Type'],'application/octet-stream')
 assert.deepEqual(req.params,{notesBytes:9000})
 assert.deepEqual(Buffer.from(await req.data.arrayBuffer()),Buffer.concat([Buffer.from(notes),Buffer.from(await file.arrayBuffer())]))
 await api.uploadRelease(file,notes,signal,()=>{})
 assert.deepEqual(reqs[1].params,{notes})
 assert.equal(reqs[1].data,file)
 await assert.rejects(async()=>api.uploadRelease(file,'测'.repeat(5400),signal,()=>{},id))
 await assert.rejects(async()=>api.uploadRelease({size:48*1024*1024+1},notes,signal,()=>{},id))
 assert.equal(reqs.length,2)
})

test('第一阶段无管理标志的杭州正式目录按只读显示',async()=>{
 const api=evaluate(fs.readFileSync(path.resolve(__dirname,'../src/api/vvHomework/releases.ts'),'utf8'),{
  '/@/utils/request':{default:async r=>({code:0,data:r.params?.platform==='android'
   ? {catalog,origin:'https://ads-api.xrc666.com/api/v1/homework/updates/android/'}
   : {catalog,publicBase:'https://ads-api.xrc666.com/api/v1/homework/updates'}})}
 })
 const signal=new AbortController().signal
 assert.equal((await api.getReleases(signal)).data.managementMode,'read-only')
 assert.equal((await api.androidReleases(signal)).data.managementMode,'read-only')
})

test('写入后核账接口拒绝访问时仍保留原编号和未决门禁',async()=>{
 const memory=new Map()
 const prev=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}})
 try{
  const api={getReleases:async()=>({data:{managementMode:'full-v1',catalog}}),getReleaseOperation:async()=>{throw Object.assign(Error('核账拒绝'),{response:{status:403}})}}
  const page=component(windows,api)
  await page.load()
  let id
  await assert.rejects(page.track(async key=>{id=key;return {data:{ok:true}}}))
  assert.equal(page.operationId.value,id)
  assert.equal(page.writeBlocked.value,true)
  assert.equal([...memory.values()][0],id)
 }finally{
  if(prev)Object.defineProperty(globalThis,'sessionStorage',prev)
  else delete globalThis.sessionStorage
 }
})

test('上传后必须再次明确提交，并以原受理件为来源，切换页面或重复点击不能重发',async()=>{
 const memory=new Map()
 const prev=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}})
 try{
  const writes=[]
  const result=(id,stage)=>({data:{id,class:'pc',release:'103',stage,createdMS:1,elapsedMS:2,action:stage==='AWAITING_SIGNATURE'?'upload':'publish'}})
  const api={
   getReleases:async()=>({data:{managementMode:'full-v1',catalog}}),
   uploadRelease:async(_f,_n,_s,_p,id)=>{writes.push(id);return result(id,'AWAITING_SIGNATURE')},
   getReleaseOperation:async(id)=>result(id,'AWAITING_SIGNATURE'),
   changeRelease:async(action,n,_s,id,source)=>{writes.push([action,n,id,source]);return result(id,'AWAITING_APPROVAL')}
  }
  const page=component(windows,api)
  await page.load()
  page.file.value={size:2}
  page.notes.value='next'
  await page.upload()
  assert.equal(writes.length,1)
  assert.equal(page.operation.value.stage,'AWAITING_SIGNATURE')
  const current=component(windows,api)
  await current.load()
  await current.checkOperation()
  const publish=()=>current.change('publish',{sequence:103},writes[0])
  await Promise.all([publish(),publish()])
  await publish()
  assert.equal(writes.length,2)
  assert.equal(writes[1][3],writes[0])
  assert.notEqual(writes[1][2],writes[0])
  assert.equal(current.operation.value.stage,'AWAITING_APPROVAL')
 }finally{
  if(prev)Object.defineProperty(globalThis,'sessionStorage',prev)
  else delete globalThis.sessionStorage
 }
})

test('手输错误或他人编号不占用当前状态，确认本人操作后才持久化并显示原批进度', async()=>{
 const filename=path.resolve(__dirname,'../src',windows)
 const descriptor=parse(fs.readFileSync(filename,'utf8'),{filename}).descriptor
 const script=compileScript(descriptor,{id:'lookup'})
 const memory=new Map()
 const prev=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}})
 try{
  const good='b'.repeat(32), bad='f'.repeat(32), pending='c'.repeat(32)
  let target=bad, fail=true
  const api={
   getReleases:async()=>({data:{managementMode:'full-v1',catalog}}),
   getReleaseOperation:async id=>{
    if(fail)throw Error('未找到本人操作')
    const base={id:good,class:'pc',action:'publish',release:'102',stage:'VERIFIED',createdMS:10,elapsedMS:100}
    if(id===pending)return {data:{...base,id,stage:'RUNNING',phase:'preparing',phaseNs:{queued:2300000000,preparing:1400000000},bottleneck:'queued',observedMS:1000}}
    return {data:base}
   }
  }
  const page=evaluate(script.content,{
   vue:{...require('vue'),onMounted(){},onBeforeUnmount(){}},
   'element-plus':{ElMessageBox:{prompt:async()=>({value:target})}},
   '/@/api/vvHomework/releases':api,'/@/api/vvHomework':{homeworkError:e=>e.message}
  }).default.setup({},{expose(){},emit(){}})
  await page.load()
  await page.lookupOperation()
  assert.equal(memory.size,0)
  assert.equal(page.operationId.value,'')
  assert.equal(page.writeBlocked.value,false)
  assert.match(page.operationError.value,/未找到本人操作/)
  target=good;fail=false
  await page.lookupOperation()
  assert.equal(page.operationId.value,good)
  assert.equal(memory.size,0)
  target=bad
  await page.lookupOperation()
  assert.equal(page.operationId.value,good)
  assert.equal(page.operation.value.stage,'VERIFIED')
  assert.equal(page.writeBlocked.value,false)
  target=pending
  await page.lookupOperation()
  assert.equal(page.operationId.value,pending)
  assert.equal([...memory.values()][0],pending)
  assert.equal(page.writeBlocked.value,true)
  assert.match(page.phaseSummary.value,/准备/)
  assert.match(page.phaseSummary.value,/排队.*2\.3/)
  assert.match(page.phaseSummary.value,/准备.*1\.4/)
  fail=true
  await page.checkOperation()
  assert.equal(page.writeBlocked.value,true)
  assert.equal([...memory.values()][0],pending)
 }finally{
  if(prev)Object.defineProperty(globalThis,'sessionStorage',prev)
  else delete globalThis.sessionStorage
 }
})

test('登记冲突必须按本人操作号回读明确拒绝才解锁，不能以 409 推断终态',async()=>{
 const memory=new Map()
 const prev=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}})
 try{
  let id='',writes=0,stage='UNKNOWN'
  const api={
   getReleases:async()=>({data:{managementMode:'full-v1',catalog}}),
   changeRelease:async(_action,_n,_signal,key)=>{writes++;id=key;throw Object.assign(Error('conflict'),{response:{status:409}})},
   getReleaseOperation:async key=>({data:{id:key,stage,class:'pc',action:'publish',release:'102',createdMS:10,elapsedMS:100}})
  }
  const page=component(windows,api)
  await page.load()
  await page.change('publish',catalog.entries[1])
  await page.checkOperation()
  assert.equal(page.operationId.value,id)
  assert.equal(page.writeBlocked.value,true)
  assert.equal([...memory.values()][0],id)
  await page.change('publish',catalog.entries[1])
  stage='REJECTED'
  await page.checkOperation()
  assert.equal(page.operation.value.stage,'REJECTED')
  assert.equal(page.writeBlocked.value,false)
  assert.equal(memory.size,0)
  assert.equal(writes,1)
 }finally{
  if(prev)Object.defineProperty(globalThis,'sessionStorage',prev)
  else delete globalThis.sessionStorage
 }
})
